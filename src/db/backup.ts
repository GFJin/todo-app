import { db, units, type Medication, type MedicationGroup, type StockEvent, type Todo } from '.'

type Backup = { version: 2; groups: MedicationGroup[]; todos: Todo[]; medications: Medication[]; stockEvents: StockEvent[] }

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const integer = (value: unknown): value is number => number(value) && Number.isSafeInteger(value) && value >= 0
const optional = (value: unknown, check: (value: unknown) => boolean) => value === undefined || check(value)
function date(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value + 'T00:00:00Z')
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function todo(value: unknown): value is Todo {
  return object(value) && text(value.id) && text(value.title) && typeof value.done === 'boolean'
    && integer(value.createdAt) && optional(value.memo, item => typeof item === 'string')
    && optional(value.dueDate, date) && optional(value.completedAt, integer)
}

function medication(value: unknown): value is Medication {
  return object(value) && text(value.id) && text(value.name) && units.some(unit => unit === value.unit)
    && number(value.dosePerIntake) && value.dosePerIntake > 0 && integer(value.lowStockDays)
    && optional(value.groupId, text) && typeof value.archived === 'boolean' && integer(value.createdAt)
}

function group(value: unknown): value is MedicationGroup {
  return object(value) && text(value.id) && text(value.name) && integer(value.createdAt)
}

function stockEvent(value: unknown): value is StockEvent {
  return object(value) && text(value.id) && text(value.medicationId) && date(value.date) && integer(value.createdAt)
    && number(value.amount) && (value.type === 'set' ? value.amount >= 0
      : (value.type === 'refill' || value.type === 'intake') && value.amount > 0)
    && optional(value.note, item => typeof item === 'string')
}

export function parseBackup(json: string): Backup {
  const data: unknown = JSON.parse(json)
  const invalid = () => new Error('백업 파일의 형식이 올바르지 않습니다.')
  if (!object(data) || (data.version !== 1 && data.version !== 2)
    || !Array.isArray(data.todos) || !data.todos.every(todo)
    || !Array.isArray(data.medications) || !data.medications.every(medication)
    || !Array.isArray(data.stockEvents) || !data.stockEvents.every(stockEvent)) throw invalid()

  const groups: unknown = data.version === 1 ? [] : data.groups
  if (!Array.isArray(groups) || !groups.every(group)) throw invalid()

  const groupIds = new Set(groups.map(entry => entry.id))
  if (data.medications.some(entry => entry.groupId !== undefined && !groupIds.has(entry.groupId))) throw invalid()

  for (const entries of [data.todos, data.medications, data.stockEvents, groups]) {
    if (new Set(entries.map(entry => entry.id)).size !== entries.length) throw invalid()
  }

  const medicationIds = new Set(data.medications.map(entry => entry.id))
  const intakeKeys = new Set<string>()
  for (const event of data.stockEvents) {
    if (!medicationIds.has(event.medicationId)) throw invalid()
    if (event.type !== 'intake') continue
    const key = JSON.stringify([event.medicationId, event.date])
    if (intakeKeys.has(key)) throw invalid()
    intakeKeys.add(key)
  }
  return { version: 2, groups, todos: data.todos, medications: data.medications, stockEvents: data.stockEvents }
}

export async function exportBackup(): Promise<Backup> {
  return db.transaction('r', db.todos, db.medications, db.stockEvents, db.groups, async () => ({
    version: 2,
    groups: await db.groups.toArray(),
    todos: await db.todos.toArray(),
    medications: await db.medications.toArray(),
    stockEvents: (await db.stockEvents.toArray()).map(({ intakeKey: _key, ...event }) => event),
  }))
}

export async function restoreBackup(backup: Backup) {
  await db.transaction('rw', db.todos, db.medications, db.stockEvents, db.groups, async () => {
    await db.groups.clear()
    await db.groups.bulkAdd(backup.groups)
    await db.todos.clear()
    await db.medications.clear()
    await db.stockEvents.clear()
    await db.todos.bulkAdd(backup.todos)
    await db.medications.bulkAdd(backup.medications)
    await db.stockEvents.bulkAdd(backup.stockEvents.map(event => ({
      ...event,
      intakeKey: event.type === 'intake' ? [event.medicationId, event.date] : undefined,
    })))
  })
}
