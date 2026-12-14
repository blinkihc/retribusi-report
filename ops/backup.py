"""One-shot PostgreSQL + private volume snapshot. No scheduler, deletion or in-place restore."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile
from datetime import datetime, timezone

os.umask(0o077)
env = os.environ
here = Path(__file__).resolve().parent
psql = ['psql', '-XAtqw', '-v', 'ON_ERROR_STOP=1']
begin = 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\n'
facts = (here / 'state.sql').read_text()
refs = """SELECT coalesce(json_agg(ref ORDER BY ref),'[]') FROM (
 SELECT file_bukti ref FROM public.laporan_retribusi WHERE file_bukti IS NOT NULL
 UNION SELECT value FROM public.settings WHERE key='logo_kabupaten' AND value<>''
) r;"""
stage = 'parameter'


def require(ok):
    if not ok:
        raise ValueError()


def run(args, sql=None):
    p = subprocess.run(args, input=sql, text=True, capture_output=True, timeout=600)
    require(p.returncode == 0)
    return p.stdout.strip()


def checksum(file):
    digest = hashlib.sha256()
    with file.open('rb') as handle:
        for chunk in iter(lambda: handle.read(1048576), b''):
            digest.update(chunk)
    return digest.hexdigest()


def directory(name):
    p = Path(name)
    require(p.is_absolute() and p.resolve(strict=True) == p and p.is_dir())
    require(p.stat().st_mode & 0o077 == 0 and p.stat().st_uid == os.getuid())
    return p


def inventory(root):
    files = {}
    for f in sorted(root.rglob('*')):
        info = f.lstat()
        require(not info.st_mode & 0o077 and not f.is_symlink())
        if f.is_dir():
            continue
        require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1)
        files[str(f.relative_to(root))] = checksum(f)
    return files


def validate_refs(items, files):
    for name in items:
        require(re.fullmatch(r'/uploads/(?:bukti-pembayaran|logo)/[^/\\\x00-\x1f]+', name))
        require(name.removeprefix('/uploads/') in files)


def current():
    return run(psql, begin + facts + '\nCOMMIT;')


def snapshot(root, store):
    global stage
    stage = 'kunci'
    with (root / '.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        dest = Path(tempfile.mkdtemp(prefix='.pending-', dir=root))
        stage = 'snapshot'
        with subprocess.Popen(psql, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                              stderr=subprocess.DEVNULL, text=True) as conn:
            try:
                conn.stdin.write(begin + "SET LOCAL idle_in_transaction_session_timeout='15min';\n"
                                 + "SELECT pg_export_snapshot();\n" + refs + '\n')
                conn.stdin.flush()
                token = conn.stdout.readline().strip()
                require(re.fullmatch('[0-9A-Fa-f-]+', token))
                references = json.loads(conn.stdout.readline())
                initial = run(psql, begin + "SET TRANSACTION SNAPSHOT '" + token + "';\n" + facts + '\nCOMMIT;')
                stage = 'lampiran'
                files = inventory(store)
                validate_refs(references, files)
                stage = 'dump'
                run(['pg_dump', '-w', '-Fc', '--no-owner', '--no-acl', '--snapshot='+token,
                     '-f', str(dest/'data.dump')])
                conn.stdin.write('COMMIT;\n')
                conn.stdin.close()
                require(conn.wait(timeout=10) == 0)
            finally:
                if conn.poll() is None:
                    conn.terminate()
        stage = 'salinan'
        shutil.copytree(store, dest/'volume', symlinks=True)
        stage = 'perubahan-saat-salin'
        require(inventory(dest/'volume') == files == inventory(store))
        require(current() == initial)
        stage = 'manifest'
        run(['pg_restore', '-l', str(dest/'data.dump')])
        (dest/'state').write_text(initial)
        digest = inventory(dest)
        (dest/'manifest.json').write_text(json.dumps(digest, sort_keys=True))
        seal = checksum(dest/'manifest.json')
        stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
        ready = root / (stamp + '-' + seal)
        require(not ready.exists())
        dest.rename(ready)
        print('OK', ready.name, flush=True)


def verify(folder):
    require(re.fullmatch(r'[0-9]{8}T[0-9]{6}Z-[0-9a-f]{64}',folder.name))
    got = inventory(folder)
    require(got.pop('manifest.json') == folder.name.split('-')[1])
    require(got == json.loads((folder/'manifest.json').read_text()))


def compare(folder, store):
    global stage
    stage = 'selisih'
    require(current() == (folder/'state').read_text())
    files = inventory(store)
    require(files == inventory(folder/'volume'))
    validate_refs(json.loads(run(psql, begin+refs+'\nCOMMIT;')),files)


def restore(folder, target, newdir):
    global stage
    stage = 'tujuan-baru'
    require(re.fullmatch('[a-z][a-z0-9_]{1,49}',target) and target != env['PGDATABASE'])
    require(newdir.is_absolute() and not newdir.exists() and not newdir.is_symlink())
    require(newdir.resolve() == newdir and folder not in newdir.parents)
    directory(newdir.parent)
    run(['createdb', '-w', '-T', 'template0', '-E', 'UTF8', target])
    stage = 'pemulihan'
    run(['pg_restore','-w','--single-transaction','--exit-on-error','--no-owner',
         '--no-acl','--dbname='+target, str(folder/'data.dump')])
    shutil.copytree(folder/'volume', newdir, symlinks=True)
    env['PGDATABASE'] = target
    compare(folder, directory(newdir))


def main():
    global stage
    require(re.fullmatch('[A-Za-z0-9_.-]+', env['PGDATABASE']) and
            all(env.get(k) for k in ['PGHOST','PGUSER','PGPORT']))
    require(run(psql, "SELECT current_setting('server_version_num')::int/10000") == '16')
    cmd = sys.argv[1]
    if cmd == 'create':
        root = directory(env['BACKUP_ROOT'])
        store = directory(env['SISRETDA_STORAGE'])
        require(root != store and root not in store.parents and store not in root.parents)
        snapshot(root, store)
        return
    folder = directory(sys.argv[2])
    stage = 'integritas'
    verify(folder)
    if cmd == 'compare':
        compare(folder, directory(env['SISRETDA_STORAGE']))
    elif cmd == 'restore':
        restore(folder, sys.argv[3], Path(sys.argv[4]))
    else:
        require(cmd == 'verify')
    print('OK', cmd)


if __name__ == '__main__':
    try:
        main()
    except Exception:
        print('TAHAN',stage,file=sys.stderr)
        sys.exit(1)
