import 'fake-indexeddb/auto'
import { afterEach, expect, test } from 'vitest'
import { db } from '.'
import { exportBackup, parseBackup, restoreBackup } from './backup'
import { addMedication, setIntake } from './medications'
import { localDate } from '../domain/dates'

afterEach(async () => { await db.delete() })

test('JSON 내보내기 후 데이터를 지우고 가져오면 세 테이블과 복용 키가 복원된다', async () => {
  await db.todos.add({ id: 'todo', title: '장보기', done: true, createdAt: 1, completedAt: 2 })
  await addMedication({ name: '테스트 약', unit: '정', dosePerIntake: 1, lowStockDays: 7 }, 10)
  const id = (await db.medications.toArray())[0].id
  await setIntake(id, localDate(), true)

  const original = await exportBackup()
  const json = JSON.stringify(original)
  await restoreBackup({ version: 1, todos: [], medications: [], stockEvents: [] })
  expect(await db.medications.count()).toBe(0)
  await restoreBackup(parseBackup(json))
  expect(await exportBackup()).toEqual(original)
  await setIntake(id, localDate(), true)
  expect(await db.stockEvents.count()).toBe(2)
})

test('같은 약과 날짜의 중복 복용 기록이 있는 백업을 거절한다', () => {
  expect(() => parseBackup(JSON.stringify({
    version: 1,
    todos: [],
    medications: [{ id: 'm', name: '약', unit: '정', dosePerIntake: 1, lowStockDays: 7, archived: false, createdAt: 1 }],
    stockEvents: ['a', 'b'].map(id => ({ id, medicationId: 'm', type: 'intake', date: '2026-12-09', amount: 1, createdAt: 2 })),
  }))).toThrow()
})
