import 'fake-indexeddb/auto'
import { afterEach, expect, test, vi } from 'vitest'
import { db } from '.'
import { addMedication, deleteMedication, recordStock, setIntake } from './medications'
import { localDate, shiftDate } from '../domain/dates'
import { computeStock } from '../domain/stock'

afterEach(async () => {
  await db.delete()
  vi.useRealTimers()
})

test('복용·해제·재체크, 동시 중복 방지, 소급 복용과 미래 날짜 제한', async () => {
  await addMedication({ name: '테스트 약', unit: '정', dosePerIntake: 1, lowStockDays: 7 }, 60)
  const id = (await db.medications.toArray())[0].id
  const today = localDate()
  const stock = async () => computeStock(await db.stockEvents.toArray())
  await Promise.all([setIntake(id, today, true), setIntake(id, today, true)])
  expect(await stock()).toBe(59)
  expect(await db.stockEvents.where('intakeKey').equals([id, today]).count()).toBe(1)
  await setIntake(id, today, false)
  expect(await stock()).toBe(60)
  await setIntake(id, today, true)
  expect(await stock()).toBe(59)
  const yesterday = shiftDate(today, -1)
  await setIntake(id, yesterday, true)
  expect(await stock()).toBe(58)
  await setIntake(id, shiftDate(today, 1), true)
  expect(await stock()).toBe(58)
  await recordStock(id, 'set', 10)
  await setIntake(id, yesterday, false)
  expect(await stock()).toBe(10)
  db.close()
  await db.open()
  expect(await stock()).toBe(10)
  await deleteMedication(id)
  expect(await db.stockEvents.count()).toBe(0)
})
