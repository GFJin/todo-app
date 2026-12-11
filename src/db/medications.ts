import { db, type Medication, type StockEvent } from '.'
import { groupMembersForDate } from "../domain/intakeHistory"
import { localDate } from '../domain/dates'

type Fields = Pick<Medication, 'name' | 'unit' | 'dosePerIntake' | 'lowStockDays' | 'groupId'>

export async function addMedication(fields: Fields, amount: number) {
  const id = crypto.randomUUID()
  const createdAt = Date.now()
  await db.transaction('rw', db.medications, db.stockEvents, db.groups, async () => {
    await checkGroup(fields.groupId)
    await db.medications.add({ ...fields, id, archived: false, createdAt })
    await db.stockEvents.add({
      id: crypto.randomUUID(), medicationId: id, type: 'set', amount, date: localDate(), createdAt,
    })
  })
}

async function addEvent(event: Omit<StockEvent, 'id' | 'createdAt'>) {
  const latest = await db.stockEvents.where({ medicationId: event.medicationId }).toArray()
  const createdAt = latest.reduce((time, entry) => Math.max(time, entry.createdAt + 1), Date.now())
  await db.stockEvents.add({ ...event, id: crypto.randomUUID(), createdAt })
}

export async function recordStock(medicationId: string, type: 'set' | 'refill', amount: number) {
  await db.transaction('rw', db.medications, db.stockEvents, async () => {
    if (!await db.medications.get(medicationId)) return
    await addEvent({ medicationId, type, amount, date: localDate() })
  })
}

async function checkGroup(groupId: string | undefined) {
  if (groupId && !await db.groups.get(groupId)) throw new Error('복용 묶음을 찾을 수 없습니다.')
}

export async function updateMedication(id: string, fields: Fields) {
  await db.transaction('rw', db.medications, db.groups, async () => {
    await checkGroup(fields.groupId)
    await db.medications.update(id, fields)
  })
}

async function writeIntake(medication: Medication, date: string, taken: boolean) {
  const intakeKey: [string, string] = [medication.id, date]
  const intake = await db.stockEvents.where('intakeKey').equals(intakeKey).first()
  if (taken && !intake) {
    await addEvent({ medicationId: medication.id, type: 'intake', amount: medication.dosePerIntake, date, intakeKey })
  }
  if (!taken && intake) await db.stockEvents.delete(intake.id)
}

export async function setIntake(medicationId: string, date: string, taken: boolean) {
  await db.transaction('rw', db.medications, db.stockEvents, async () => {
    if (date > localDate()) return
    const medication = await db.medications.get(medicationId)
    if (medication && !medication.archived) await writeIntake(medication, date, taken)
  })
}

export async function setGroupIntake(groupId: string, date: string, taken: boolean, options: { registeredByDate?: boolean } = {}) {
  await db.transaction('rw', db.medications, db.stockEvents, async () => {
    if (date > localDate()) return
    const members = await db.medications.where({ groupId }).filter(medication => !medication.archived).toArray()
    const registrations = members.map(medication => ({ medication, date: localDate(new Date(medication.createdAt)) }))
    const eligible = options.registeredByDate ? groupMembersForDate(registrations, date) : registrations
    for (const { medication } of eligible) await writeIntake(medication, date, taken)
  })
}

export async function deleteMedication(id: string) {
  await db.transaction('rw', db.medications, db.stockEvents, async () => {
    await db.stockEvents.where({ medicationId: id }).delete()
    await db.medications.delete(id)
  })
}
