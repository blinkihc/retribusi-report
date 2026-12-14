import { businessZone } from '../../src/lib/business-time'

export { businessDay, businessNow, businessZone } from '../../src/lib/business-time'
export const printTime = () =>
  `${new Date().toLocaleString('id-ID', { timeZone: businessZone })} ${businessZone}`
