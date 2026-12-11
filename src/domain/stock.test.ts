import { expect, test } from 'vitest'
import { computeStock, stockStatus } from './stock'

test('초기 60정은 60일분이다', () => {
  const stock = computeStock([{ type: 'set', amount: 60, createdAt: 1, date: '2026-12-01' }])
  expect(stockStatus(stock, 1, 7, '2026-12-09', false)).toMatchObject({ days: 60, low: false })
})

test('가장 최근 수량 수정 이후 기록만 적용한다', () => {
  const before = { type: 'intake', amount: 1, createdAt: 2, date: '2026-12-01' } as const
  const after = { type: 'intake', amount: 1, createdAt: 4, date: '2026-12-01' } as const
  const events = [{ type: 'set', amount: 60, createdAt: 1, date: '2026-12-01' }, { type: 'set', amount: 10, createdAt: 3, date: '2026-12-01' }] as const
  expect(computeStock([after, ...events, before])).toBe(9)
  expect(computeStock([...events, before])).toBe(10)
  expect(computeStock(events)).toBe(10)
})

test('약 받음으로 5정에서 65정이 된다', () => {
  expect(computeStock([{ type: 'set', amount: 5, createdAt: 1, date: '2026-12-01' }, { type: 'refill', amount: 60, createdAt: 2, date: '2026-12-01' }])).toBe(65)
})

test('7일 기준을 포함하고 오늘 복용 여부를 소진일에 반영한다', () => {
  expect(stockStatus(7, 1, 7, '2026-12-29', false)).toMatchObject({ days: 7, depletionDate: '2027-01-04', low: true })
  expect(stockStatus(7, 1, 7, '2026-12-29', true).depletionDate).toBe('2027-01-05')
})

test('0정에서 차감한 기록은 음수 재고가 되고 경고를 표시한다', () => {
  const stock = computeStock([{ type: 'set', amount: 0, createdAt: 1, date: '2026-12-01' }, { type: 'intake', amount: 1, createdAt: 2, date: '2026-12-01' }])
  expect(stock).toBe(-1)
  expect(stockStatus(stock, 1, 7, '2026-12-09', true)).toMatchObject({ days: 0, needsCheck: true })
})

test('ml 단위 소수 수량과 복용 가능 일수를 정확히 계산한다', () => {
  const stock = computeStock([{ type: 'set', amount: 0.4, createdAt: 1, date: '2026-12-01' }, { type: 'intake', amount: 0.1, createdAt: 2, date: '2026-12-01' }])
  expect(stock).toBe(0.3)
  expect(stockStatus(stock, 0.1, 7, '2026-12-09', false).days).toBe(3)
})

test('12/09에 센 40정은 12/05 소급 복용에 유지되고 12/10 복용은 차감된다', () => {
  const initial = { type: 'set', amount: 40, date: '2026-12-09', createdAt: 1 } as const
  const backdated = { type: 'intake', amount: 4, date: '2026-12-05', createdAt: 2 } as const
  const later = { type: 'intake', amount: 4, date: '2026-12-10', createdAt: 3 } as const
  expect(computeStock([initial, backdated])).toBe(40)
  expect(computeStock([initial, backdated, later])).toBe(36)
})

test('같은 날 수량 수정 전 복용은 이미 반영됐고 수정 후 복용만 차감한다', () => {
  const count = { type: 'set', amount: 30, date: '2026-12-09', createdAt: 2 } as const
  const intake = { type: 'intake', amount: 4, date: count.date } as const
  expect(computeStock([{ ...intake, createdAt: 1 }, count])).toBe(30)
  expect(computeStock([count, { ...intake, createdAt: 3 }])).toBe(26)
})
