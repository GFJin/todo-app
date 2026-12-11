import { expect, test } from 'vitest'
import { createIntakeHistory, defaultHistoryStart, monthDays, summarizeIntake } from './intakeHistory'

const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`
const member = (id: string, n: number, archived = false) => ({ id, createdAt: new Date(day(n) + 'T12:00:00').getTime(), archived })
const intake = (medicationId: string, n: number) => ({ medicationId, date: day(n), type: 'intake' as const })

test('시작·종료일을 포함하며 빠진 날은 선택 범위 안에서 최근순이다', () => {
  const history = createIntakeHistory([member('A', 4)], [1, 2, 4, 5, 6, 8, 9, 10].map(n => intake('A', n)), false)
  const status = (date: string) => history(date).status
  expect(summarizeIntake(day(1), day(10), day(10), status)).toEqual({
    total: 10, taken: 8, partial: 0, percent: 80, missed: [day(7), day(3)], todayPending: false,
  })
  expect(summarizeIntake(day(1), day(5), day(10), status)).toEqual({
    total: 5, taken: 4, partial: 0, percent: 80, missed: [day(3)], todayPending: false,
  })
})

test('종료일이 오늘이고 미체크이면 분모에서 제외한다', () => {
  const history = createIntakeHistory([member('A', 1)], [1, 2, 4, 5, 6, 8, 9].map(n => intake('A', n)), false)
  const status = (date: string) => history(date).status
  expect(summarizeIntake(day(1), day(10), day(10), status)).toMatchObject({ total: 9, taken: 7, todayPending: true })
  expect(summarizeIntake(day(10), day(10), day(10), status)).toMatchObject({ total: 0, taken: 0, percent: 0 })
  expect(summarizeIntake(day(1), day(7), day(10), status)).toMatchObject({ total: 7, taken: 5, todayPending: false })
})

test('그날 등록된 활성 약만 묶음에 포함하고 일부 복용은 별도로 센다', () => {
  const members = [member('B', 5), member('A', 1), member('C', 1, true)]
  const history = createIntakeHistory(members, [1, 2, 3, 4, 5].map(n => intake('A', n)), true)
  expect(defaultHistoryStart(members, day(10))).toBe(day(1))
  for (const n of [1, 2, 3, 4]) expect(history(day(n))).toEqual({ status: 'taken', eligible: 1 })
  expect(history(day(5))).toEqual({ status: 'partial', eligible: 2 })
  expect(history('2026-11-30')).toEqual({ status: 'missed', eligible: 2 })
  expect(summarizeIntake(day(1), day(5), day(5), date => history(date).status)).toMatchObject({
    total: 5, taken: 4, partial: 1, missed: [],
  })
})

test('로컬 달력의 윤년과 월 경계를 계산한다', () => {
  const month = monthDays('2028-02')
  expect(month.weekday).toBe(2)
  expect(month.days).toHaveLength(29)
  expect(month.days.at(-1)).toBe('2028-02-29')
})

test('모든 구성 약보다 이른 12/05~12/10은 보관 안 된 약 전체로 체크 상태를 판정한다', () => {
  const members = [member('A', 11), member('B', 11), member('보관', 11, true)]
  for (const n of [5, 6, 7, 8, 9, 10]) {
    expect(createIntakeHistory(members, [], true)(day(n))).toEqual({ status: 'missed', eligible: 2 })
    expect(createIntakeHistory(members, [intake('A', n)], true)(day(n))).toEqual({ status: 'partial', eligible: 2 })
    expect(createIntakeHistory(members, [intake('A', n), intake('B', n)], true)(day(n))).toEqual({ status: 'taken', eligible: 2 })
  }
})
