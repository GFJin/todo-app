export function localDate(date = new Date()) {
  const pad = (number: number) => String(number).padStart(2, '0')
  return [String(date.getFullYear()).padStart(4, "0"), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
}

export function shiftDate(value: string, days: number) {
  const date = new Date(value + 'T12:00:00')
  date.setDate(date.getDate() + days)
  return localDate(date)
}

export function shortDate(value: string) {
  return value.slice(5).replace('-', '/')
}
