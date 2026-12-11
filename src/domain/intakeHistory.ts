import type { Medication, StockEvent } from '../db'
import { localDate, shiftDate } from './dates'

export type IntakeStatus = 'taken' | 'partial' | 'missed'
type Member = Pick<Medication, 'id' | 'createdAt' | 'archived'>
type Intake = Pick<StockEvent, 'medicationId' | 'date' | 'type'>

export function defaultHistoryStart(members: readonly Member[], today: string) {
  return members.reduce((earliest, member) => {
    const registered = localDate(new Date(member.createdAt))
    return registered < earliest ? registered : earliest
  }, today)
}

export function groupMembersForDate<T extends { date: string }>(activeMembers: readonly T[], date: string) {
  const registered = activeMembers.filter(member => member.date <= date)
  return registered.length ? registered : activeMembers
}

export function createIntakeHistory(members: readonly Member[], events: readonly Intake[], group: boolean) {
  const registrations = members.filter(member => !group || !member.archived)
    .map(member => ({ id: member.id, date: localDate(new Date(member.createdAt)) }))
  const intakes = new Map<string, Set<string>>()
  for (const event of events) {
    if (event.type !== 'intake') continue
    const ids = intakes.get(event.date) ?? new Set<string>()
    ids.add(event.medicationId)
    intakes.set(event.date, ids)
  }

  return (date: string) => {
    const membersForDate = group ? groupMembersForDate(registrations, date) : registrations
    const eligible = membersForDate.length
    const checkedIds = intakes.get(date)
    const checked = membersForDate.filter(member => checkedIds?.has(member.id)).length
    const status: IntakeStatus = checked === 0 ? 'missed' : checked === eligible ? 'taken' : 'partial'
    return { status, eligible }
  }
}

export function summarizeIntake(start: string, end: string, today: string, statusFor: (date: string) => IntakeStatus) {
  const todayPending = end === today && statusFor(today) === 'missed'
  let total = 0
  let taken = 0
  let partial = 0
  const missed: string[] = []
  for (let date = todayPending ? shiftDate(end, -1) : end; date >= start; date = shiftDate(date, -1)) {
    total++
    const status = statusFor(date)
    if (status === 'taken') taken++
    else if (status === 'partial') partial++
    else missed.push(date)
    if (date === start) break
  }
  return { total, taken, partial, missed, todayPending, percent: total ? Math.round(taken / total * 100) : 0 }
}

export function monthDays(month: string) {
  const first = month + '-01'
  const weekday = new Date(first + 'T12:00:00').getDay()
  const days: string[] = []
  for (let date = first; date.startsWith(month); date = shiftDate(date, 1)) days.push(date)
  return { weekday, days }
}
