import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { db } from '.'
import { deleteGroup, saveGroup } from './groups'
import { addMedication, setGroupIntake, setIntake, updateMedication } from './medications'
import { localDate, shiftDate } from '../domain/dates'
import { computeStock } from '../domain/stock'

beforeEach(async () => { await db.open() })
afterEach(async () => { await db.delete() })

async function setup() {
  await saveGroup('매일 약', [])
  const group = (await db.groups.toArray())[0]
  for (const [name, amount, dosePerIntake] of [['A', 40, 4], ['B', 5, 1], ['C', 28, 1]] as const) {
    await addMedication({ name, unit: '정', dosePerIntake, lowStockDays: 7, groupId: group.id }, amount)
  }
  const medications = (await db.medications.toArray()).sort((a, b) => a.name.localeCompare(b.name))
  const stock = () => Promise.all(medications.map(async ({ id }) =>
    computeStock(await db.stockEvents.where({ medicationId: id }).toArray())))
  return { group, medications, stock }
}

test('묶음 체크는 각 약의 복용량을 차감하고 해제하면 모두 복원한다', async () => {
  const { group, stock } = await setup()
  await setGroupIntake(group.id, localDate(), true)
  expect(await stock()).toEqual([36, 4, 27])
  await setGroupIntake(group.id, localDate(), false)
  expect(await stock()).toEqual([40, 5, 28])
  await setGroupIntake(group.id, shiftDate(localDate(), 1), true)
  expect(await stock()).toEqual([40, 5, 28])
})

test('일부 복용 상태에서는 미체크 약만 기록하고 보관한 약은 묶음 체크와 해제에서 제외한다', async () => {
  const { group, medications: [a, b, c], stock } = await setup()
  const today = localDate()
  await setIntake(a.id, today, true)
  await Promise.all([setGroupIntake(group.id, today, true), setGroupIntake(group.id, today, true)])
  expect(await stock()).toEqual([36, 4, 27])
  expect(await db.stockEvents.where('intakeKey').equals([b.id, today]).count()).toBe(1)
  await db.medications.update(c.id, { archived: true })
  await setGroupIntake(group.id, today, false)
  expect(await stock()).toEqual([40, 5, 27])
  await setGroupIntake(group.id, today, true)
  expect(await stock()).toEqual([36, 4, 27])
})

test('묶음 수정과 개별 약 수정으로 소속을 바꾸고 삭제하면 약·기록·재고를 유지한다', async () => {
  const { group, medications: [a, b, c], stock } = await setup()
  await setGroupIntake(group.id, localDate(), true)
  await saveGroup('새 이름', [a.id, b.id], group.id)
  expect(await db.groups.get(group.id)).toMatchObject({ name: '새 이름' })
  expect((await db.medications.get(c.id))?.groupId).toBeUndefined()
  await updateMedication(c.id, { ...c, groupId: group.id })
  expect((await db.medications.get(c.id))?.groupId).toBe(group.id)
  const history = await db.stockEvents.toArray()
  await deleteGroup(group.id)
  expect(await db.groups.count()).toBe(0)
  expect(await db.medications.count()).toBe(3)
  expect((await db.medications.toArray()).map(medication => medication.groupId)).toEqual([undefined, undefined, undefined])
  expect(await db.stockEvents.toArray()).toEqual(history)
  expect(await stock()).toEqual([36, 4, 27])
})

test('묶음 체크 중 한 약 기록이 실패하면 앞선 약의 기록도 롤백한다', async () => {
  const { group, stock } = await setup()
  const id = crypto.randomUUID()
  const uuid = vi.spyOn(crypto, 'randomUUID').mockReturnValue(id)
  try {
    await expect(setGroupIntake(group.id, localDate(), true)).rejects.toHaveProperty('name', 'ConstraintError')
    expect(await stock()).toEqual([40, 5, 28])
    expect(await db.stockEvents.count()).toBe(3)
  } finally {
    uuid.mockRestore()
  }
})


test('기록 달력에서 소급 체크와 해제는 그날 등록된 약에만 적용한다', async () => {
  const { group, medications: [a, b, c], stock } = await setup()
  const yesterday = shiftDate(localDate(), -1)
  await db.medications.update(a.id, { createdAt: new Date(yesterday + 'T12:00:00').getTime() })
  await setGroupIntake(group.id, yesterday, true, { registeredByDate: true })
  expect(await db.stockEvents.filter(event => event.type === 'intake').toArray()).toMatchObject([{ medicationId: a.id }])
  await setIntake(b.id, yesterday, true)
  await db.medications.update(c.id, { archived: true })
  await setGroupIntake(group.id, yesterday, false, { registeredByDate: true })
  expect(await db.stockEvents.filter(event => event.type === 'intake').toArray()).toMatchObject([{ medicationId: b.id }])
  expect(await stock()).toEqual([40, 5, 28])
})

test('모든 구성 약보다 이른 날짜도 묶음 기록에서 체크하고 해제할 수 있다', async () => {
  const { group, medications: [a, b, c], stock } = await setup()
  const yesterday = shiftDate(localDate(), -1)
  await db.medications.update(c.id, { archived: true })
  await setGroupIntake(group.id, yesterday, true, { registeredByDate: true })
  expect(await db.stockEvents.where('intakeKey').anyOf([[a.id, yesterday], [b.id, yesterday], [c.id, yesterday]])
    .primaryKeys()).toHaveLength(2)
  expect(await stock()).toEqual([40, 5, 28])
  await setGroupIntake(group.id, yesterday, false, { registeredByDate: true })
  expect(await db.stockEvents.filter(event => event.type === 'intake').count()).toBe(0)
})
