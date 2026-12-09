import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { db } from '.'
import { exportBackup, parseBackup, restoreBackup } from './backup'
import { addMedication, setIntake } from './medications'
import { saveGroup } from "./groups"
import { localDate } from '../domain/dates'

beforeEach(async () => { await db.open() })
afterEach(async () => { await db.delete() })

test('JSON 내보내기 후 데이터를 지우고 가져오면 묶음과 복용 키가 복원된다', async () => {
  await db.todos.add({ id: 'todo', title: '장보기', done: true, createdAt: 1, completedAt: 2 })
  await saveGroup("매일 약", [])
  const groupId = (await db.groups.toArray())[0].id
  await addMedication({ groupId, name: '테스트 약', unit: '정', dosePerIntake: 1, lowStockDays: 7 }, 10)
  const id = (await db.medications.toArray())[0].id
  await setIntake(id, localDate(), true)

  const original = await exportBackup()
  const json = JSON.stringify(original)
  await restoreBackup({ version: 2, groups: [], todos: [], medications: [], stockEvents: [] })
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

test("v1 백업을 가져오면 기존 데이터가 개별 약으로 복원된다", async () => {
  const medication = { id: "legacy", name: "이전 약", unit: "정", dosePerIntake: 1, lowStockDays: 7, archived: false, createdAt: 1 }
  const intake = { id: "i", medicationId: "legacy", type: "intake", date: "2026-12-09", amount: 1, createdAt: 2 }
  await saveGroup("덮어쓸 묶음", [])
  await restoreBackup(parseBackup(JSON.stringify({ version: 1, todos: [], medications: [medication], stockEvents: [intake] })))
  expect(await exportBackup()).toEqual({ version: 2, todos: [], groups: [], medications: [medication], stockEvents: [intake] })
})

test("존재하지 않는 묶음을 참조하는 약이 있는 v2 백업을 거절한다", () => {
  const medication = { id: "m", name: "약", unit: "정", dosePerIntake: 1, lowStockDays: 7, archived: false, createdAt: 1, groupId: "missing" }
  expect(() => parseBackup(JSON.stringify({ version: 2, todos: [], groups: [], medications: [medication], stockEvents: [] }))).toThrow()
})
