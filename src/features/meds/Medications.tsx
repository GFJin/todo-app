import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Medication, type StockEvent } from '../../db'
import { deleteMedication, recordStock, setIntake } from '../../db/medications'
import { shiftDate, shortDate } from '../../domain/dates'
import { computeStock, stockStatus } from '../../domain/stock'
import MedicationForm from './MedicationForm'

const eventLabels = { intake: '복용 −', refill: '약 받음 +', set: '수량 수정 =' }
const formatAmount = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 12 }).format

export default function Medications({ today }: { today: string }) {
  const data = useLiveQuery(() => db.transaction('r', db.medications, db.stockEvents, async () => ({
    medications: await db.medications.orderBy('createdAt').toArray(),
    events: await db.stockEvents.toArray(),
  })))
  const [selectedDate, setSelectedDate] = useState<string>()
  const [selectedId, setSelectedId] = useState<string>()
  const [showArchived, setShowArchived] = useState(false)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const date = selectedDate && selectedDate < today ? selectedDate : today
  const dateLabel = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(new Date(date + 'T12:00:00'))
  const selected = data?.medications.find(medication => medication.id === selectedId)

  async function run(action: () => Promise<unknown>) {
    setError('')
    try {
      await action()
    } catch {
      setError("변경 사항을 저장하지 못했습니다. 다시 시도해 주세요.")
    }
  }

  function card(medication: Medication, events: StockEvent[], detail = false) {
    const stock = computeStock(events)
    const checked = events.some(event => event.type === 'intake' && event.date === date)
    const takenToday = events.some(event => event.type === 'intake' && event.date === today)
    const status = stockStatus(stock, medication.dosePerIntake, medication.lowStockDays, today, takenToday)
    return <article key={medication.id} className="panel stack">
      {detail ? <h2 className="wrap">{medication.name}</h2> : <button className="card-title wrap" onClick={() => {
        setSelectedId(medication.id)
        window.scrollTo({ top: 0 })
      }}>{medication.name} <span aria-hidden="true">›</span></button>}
      <div className="actions">
        {status.low && <span className="badge">곧 떨어짐</span>}
        {status.needsCheck && <span className="badge warning">수량 확인 필요</span>}
        {medication.archived && <span className="badge">보관 중</span>}
      </div>
      <p className="stock">남은 {formatAmount(stock)}{medication.unit}</p>
      <p className="muted">약 {status.days}일분{status.depletionDate && ` · ${shortDate(status.depletionDate)} 소진 예상`}</p>
      {!medication.archived && <button aria-pressed={checked} onClick={() => void run(() => setIntake(medication.id, date, !checked))}>
        {checked ? '✓' : '□'} {detail ? (date === today ? '오늘' : dateLabel) + ' ' : ''}
        {checked ? '복용 완료' : detail ? '복용' : date === today ? '오늘 복용' : '이 날짜에 복용'}
      </button>}
    </article>
  }

  const eventsFor = (id: string) => data?.events.filter(event => event.medicationId === id) ?? []

  function stockForm(event: FormEvent<HTMLFormElement>, medication: Medication, type: 'set' | 'refill') {
    event.preventDefault()
    const form = event.currentTarget
    const amount = Number(new FormData(form).get('amount'))
    void run(async () => {
      if (type === 'refill' && amount <= 0) {
        const input = form.elements.namedItem('amount') as HTMLInputElement
        input.setCustomValidity('받은 수량은 0보다 커야 합니다.')
        input.reportValidity()
        return
      }
      await recordStock(medication.id, type, amount)
      form.reset()
    })
  }

  const visible = data?.medications.filter(medication => showArchived === medication.archived)

  return <div className="stack">
    {error && <p role="alert" className="warning">{error}</p>}
    {editing ? <MedicationForm medication={selected} onClose={() => setEditing(false)} run={run} /> : selected ? <>
      <button className="justify-self-start" onClick={() => setSelectedId(undefined)}>‹ 약 목록</button>
      {card(selected, eventsFor(selected.id), true)}
      <div className="panel stack">
        {(['refill', 'set'] as const).map(type => <form key={type} className="stack" onSubmit={event => stockForm(event, selected, type)}>
          <label>{type === 'refill' ? '받은 수량' : '실제 수량'} ({selected.unit})
            <input type="number" name="amount" min="0" step="any" required onInput={event => event.currentTarget.setCustomValidity('')} />
          </label>
          <button type="submit">{type === 'refill' ? '약 받음 +N' : '수량 수정 =N'}</button>
        </form>)}
        <div className="actions">
          <button onClick={() => setEditing(true)}>약 정보 수정</button>
          <button onClick={() => {
            if (selected.archived || window.confirm('복용을 중단하고 약을 보관할까요?')) {
              void run(async () => {
                await db.medications.update(selected.id, { archived: !selected.archived })
                setSelectedId(undefined)
              })
            }
          }}>{selected.archived ? '보관 해제' : '보관'}</button>
          <button className="danger" onClick={() => {
            if (window.confirm('이 약과 모든 복용 이력을 삭제할까요?')) void run(async () => {
              await deleteMedication(selected.id)
              setSelectedId(undefined)
            })
          }}>삭제</button>
        </div>
      </div>
      <section className="panel stack">
        <h2>수량 이력</h2>
        <ul className="history">{eventsFor(selected.id).sort((a, b) => b.createdAt - a.createdAt).map(event =>
          <li key={event.id}><time dateTime={event.date}>{shortDate(event.date)}</time> {eventLabels[event.type]}{formatAmount(event.amount)}</li>
        )}</ul>
      </section>
    </> : <>
      <div className="date-controls">
        <button aria-label="이전 날짜" onClick={() => setSelectedDate(shiftDate(date, -1))}>‹</button>
        <button className="date-label" aria-label={date === today ? undefined : '오늘로 이동'} onClick={() => setSelectedDate(undefined)}>
          {dateLabel}
          {date === today && ' (오늘)'}
        </button>
        <button aria-label="다음 날짜" disabled={date >= today} onClick={() => setSelectedDate(shiftDate(date, 1))}>›</button>
      </div>
      {visible?.length === 0 && <p className="empty">{showArchived ? '보관 중인 약이 없습니다.' : '등록한 약이 없습니다.'}</p>}
      {visible?.map(medication => card(medication, eventsFor(medication.id)))}
      {!showArchived && <button className="primary" onClick={() => setEditing(true)}>+ 약 추가</button>}
      <button onClick={() => setShowArchived(!showArchived)}>{showArchived ? '복용 중인 약 보기' : '보관한 약 보기'}</button>
    </>}
  </div>
}
