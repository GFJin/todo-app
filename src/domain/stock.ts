import type { StockEvent } from '../db'
import { shiftDate } from './dates'

type StockEntry = Pick<StockEvent, 'type' | 'amount' | 'createdAt'>

export function computeStock(events: readonly StockEntry[]) {
  let latestSet: StockEntry | undefined
  for (const event of events) {
    if (event.type === 'set' && (!latestSet || event.createdAt >= latestSet.createdAt)) latestSet = event
  }

  return events.reduce((stock, event) => {
    if (event.type === 'set' || (latestSet && event.createdAt <= latestSet.createdAt)) return stock
    return stock + (event.type === 'refill' ? event.amount : -event.amount)
  }, latestSet?.amount ?? 0)
}

export function stockStatus(stock: number, dose: number, lowStockDays: number, today: string, takenToday: boolean) {
  const days = Math.max(0, Math.floor(stock / dose))
  return {
    days,
    depletionDate: shiftDate(today, days ? days - Number(!takenToday) : 0),
    low: days <= lowStockDays,
    needsCheck: stock < 0,
  }
}
