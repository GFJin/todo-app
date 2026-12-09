import Dexie, { type EntityTable } from 'dexie'

export type Todo = {
  id: string
  title: string
  memo?: string
  dueDate?: string
  done: boolean
  createdAt: number
  completedAt?: number
}

export const units = ['정', '캡슐', '포', 'ml'] as const

export type Medication = {
  id: string
  name: string
  unit: typeof units[number]
  dosePerIntake: number
  lowStockDays: number
  archived: boolean
  createdAt: number
}

export type StockEvent = {
  id: string
  medicationId: string
  type: 'set' | 'refill' | 'intake'
  amount: number
  date: string
  createdAt: number
  note?: string
  intakeKey?: [string, string]
}

export const db = new Dexie('haru-manager') as Dexie & {
  todos: EntityTable<Todo, 'id'>
  medications: EntityTable<Medication, 'id'>
  stockEvents: EntityTable<StockEvent, 'id'>
}

db.version(1).stores({
  todos: 'id, createdAt',
  medications: 'id, createdAt',
  stockEvents: 'id, medicationId, &intakeKey',
})
