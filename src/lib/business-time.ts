// Sisretda uses WIB for business days. Deposit dates are calendar values, not instants.
export const businessZone = 'Asia/Jakarta'
const calendar = new Intl.DateTimeFormat('sv-SE', {
  timeZone: businessZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
export const businessDay = (instant = new Date()) => calendar.format(instant)
// A local calendar carrier for getDay/getMonth and date arithmetic only.
export function businessNow() {
  return new Date(`${businessDay()}T12:00:00`)
}

export const businessClock = (date: Date) =>
  date.toLocaleTimeString('id-ID', {
    timeZone: businessZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
export const businessStamp = (instant: Date | string) =>
  `${new Intl.DateTimeFormat('id-ID', {
    timeZone: businessZone,
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(instant))} WIB`
