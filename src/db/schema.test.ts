import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { expect, test } from 'vitest'
import { db } from './index'
import { computeStock } from '../domain/stock'

test('v1에서 v2로 올려도 할 일·약·복용 이력과 중복 방지 키를 유지한다', async () => {
  const previous = new Dexie(db.name)
  previous.version(1).stores({
    todos: 'id, createdAt',
    medications: 'id, createdAt',
    stockEvents: 'id, medicationId, &intakeKey',
  })
  const todo = { id: 't', title: '장보기', done: true, createdAt: 1, completedAt: 2 }
  const medication = { id: 'm', name: '약', unit: '정', dosePerIntake: 1, lowStockDays: 7, archived: false, createdAt: 1 }
  const set = { id: 's', medicationId: 'm', type: 'set', amount: 10, date: '2026-12-08', createdAt: 1 }
  const intake = { id: 'i', medicationId: 'm', type: 'intake', amount: 1, date: '2026-12-09', createdAt: 2, intakeKey: ['m', '2026-12-09'] }
  try {
    await previous.table('todos').add(todo)
    await previous.table('medications').add(medication)
    await previous.table('stockEvents').bulkAdd([set, intake])
    previous.close()
    await db.open()
    expect(db.verno).toBe(2)
    expect(await db.todos.toArray()).toEqual([todo])
    expect(await db.medications.toArray()).toEqual([medication])
    expect(await db.groups.count()).toBe(0)
    expect(await db.stockEvents.orderBy('id').toArray()).toEqual([intake, set])
    expect(computeStock(await db.stockEvents.toArray())).toBe(9)
    await expect(db.stockEvents.add({
      id: 'duplicate', medicationId: 'm', type: 'intake', amount: 1, date: '2026-12-09',
      createdAt: 3, intakeKey: ['m', '2026-12-09'],
    })).rejects.toHaveProperty('name', 'ConstraintError')
  } finally {
    previous.close()
    await db.delete()
  }
})
