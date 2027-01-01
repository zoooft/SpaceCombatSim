import { mono } from './scope'
export const scopeText = mono(13)
export const rangeText = (meters: number) =>
  meters >= 1000 ? (meters / 1000).toFixed(2) + ' KM' : Math.round(meters) + ' M'
export const percent = (ratio: number) => Math.ceil(Math.max(0, ratio) * 100) + '%'
export const hullValue = (n: number) => {
  const v = Math.ceil(n)
  return v < 1000 ? String(v) : Math.floor(v / 1000) + ',' + String(v % 1000).padStart(3, '0')
}
