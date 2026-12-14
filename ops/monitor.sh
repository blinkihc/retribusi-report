#!/usr/bin/env bash
set -euo pipefail
fail() { printf 'TAHAN %s\n' "$1" >&2; exit 1; }
port=${PORT:-5000}
[[ "$port" =~ ^[0-9]{1,5}$ ]] || fail port
for endpoint in health ready; do
  code=$(curl -q --noproxy '*' --max-time 8 -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/$endpoint") || fail "$endpoint"
  [[ $code == 200 ]] || fail "$endpoint"
done
percent=$(df -P -- "$SISRETDA_STORAGE" | awk 'END{gsub(/%/,"",$5);print $5}') || fail volume
[[ $percent =~ ^[0-9]+$ ]] && (( percent < 85 )) || fail kapasitas
python3 -B - "$BACKUP_ROOT" <<'PY'
import datetime as dt, pathlib, re, sys
now=dt.datetime.now(dt.timezone.utc)
names=[d.name for d in pathlib.Path(sys.argv[1]).iterdir() if d.is_dir() and not d.is_symlink() and re.fullmatch('[0-9]{8}T[0-9]{6}Z-[a-f0-9]{64}', d.name) and (d/'manifest.json').is_file()]
if not names: sys.exit('TAHAN cadangan kosong')
age=now-dt.datetime.strptime(max(names)[:16],'%Y%m%dT%H%M%SZ').replace(tzinfo=dt.timezone.utc)
if not 0<=age.total_seconds()<93600: sys.exit('TAHAN usia cadangan')
print('OK layanan, volume, usia cadangan')
PY
