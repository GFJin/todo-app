import { expect, test } from 'vitest'
import { db } from './index'

test('기기에 세 종류의 데이터를 저장하는 스키마를 등록한다', () => {
  expect(db.tables.map(table => table.name)).toEqual(['todos', 'medications', 'stockEvents'])
  expect(db.stockEvents.schema.idxByName.intakeKey.unique).toBe(true)
})
