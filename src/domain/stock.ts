import type { StockEvent } from '../db'
import { shiftDate } from './dates'

type StockEntry = Pick<StockEvent, 'type' | 'amount' | 'createdAt' | 'date'>

// Count decimal quantities such as 0.1 ml without accumulating binary rounding errors.
function decimalParts(value: number) {
  const [mantissa, exponent = '0'] = String(value).split('e')
  const [whole, fraction = ''] = mantissa.split('.')
  return { coefficient: BigInt(whole + fraction), scale: fraction.length - Number(exponent) }
}

export function latestStockSet(events: readonly StockEntry[]) {
  let latestSet: StockEntry | undefined
  for (const event of events) {
    if (event.type === 'set' && (!latestSet || event.createdAt >= latestSet.createdAt)) latestSet = event
  }

  return latestSet
}

export function affectsStock(event: StockEntry, latestSet?: StockEntry) {
  if (event.type === 'set') return false
  if (!latestSet) return true
  if (event.type === 'refill') return event.createdAt > latestSet.createdAt
  return event.date > latestSet.date || (event.date === latestSet.date && event.createdAt > latestSet.createdAt)
}

export function computeStock(events: readonly StockEntry[]) {
  const latestSet = latestStockSet(events)
  const changes = events.filter(event => affectsStock(event, latestSet))
  const amounts = [latestSet?.amount ?? 0, ...changes.map(event => event.type === 'refill' ? event.amount : -event.amount)]
  const parts = amounts.map(decimalParts)
  const scale = parts.reduce((max, part) => Math.max(max, part.scale), 0)
  const total = parts.reduce((sum, part) => sum + part.coefficient * 10n ** BigInt(scale - part.scale), 0n)
  return Number(`${total}e${-scale}`)
}

function fullDoses(stock: number, dose: number) {
  if (stock <= 0) return 0
  if (!Number.isFinite(stock)) return stock
  const quantity = decimalParts(stock)
  const serving = decimalParts(dose)
  const scale = Math.max(quantity.scale, serving.scale)
  return Number((quantity.coefficient * 10n ** BigInt(scale - quantity.scale))
    / (serving.coefficient * 10n ** BigInt(scale - serving.scale)))
}

export function stockStatus(stock: number, dose: number, lowStockDays: number, today: string, takenToday: boolean) {
  const days = fullDoses(stock, dose)
  const depletionDate = shiftDate(today, days ? days - Number(!takenToday) : 0)
  return {
    days,
    depletionDate: /^\d{4}-\d{2}-\d{2}$/.test(depletionDate) ? depletionDate : null,
    low: days <= lowStockDays,
    needsCheck: stock < 0,
  }
}
