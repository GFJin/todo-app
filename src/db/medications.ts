import { db, type Medication, type StockEvent } from '.'
import { localDate } from '../domain/dates'

type Fields = Pick<Medication, 'name' | 'unit' | 'dosePerIntake' | 'lowStockDays'>

export async function addMedication(fields: Fields, amount: number) {
  const id = crypto.randomUUID()
  const createdAt = Date.now()
  await db.transaction('rw', db.medications, db.stockEvents, async () => {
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

export async function setIntake(medicationId: string, date: string, taken: boolean) {
  await db.transaction('rw', db.medications, db.stockEvents, async () => {
    if (date > localDate()) return
    const medication = await db.medications.get(medicationId)
    if (!medication || medication.archived) return
    const intakeKey: [string, string] = [medicationId, date]
    const intake = await db.stockEvents.where('intakeKey').equals(intakeKey).first()
    if (taken && !intake) {
      await addEvent({ medicationId, type: 'intake', amount: medication.dosePerIntake, date, intakeKey })
    }
    if (!taken && intake) await db.stockEvents.delete(intake.id)
  })
}

export async function deleteMedication(id: string) {
  await db.transaction('rw', db.medications, db.stockEvents, async () => {
    await db.stockEvents.where({ medicationId: id }).delete()
    await db.medications.delete(id)
  })
}
