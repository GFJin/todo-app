import { useMemo, useState } from 'react'
import type { Medication, StockEvent } from '../../db'
import { localDate, shiftDate, shortDate } from '../../domain/dates'
import { createIntakeHistory, defaultHistoryStart, monthDays, summarizeIntake } from '../../domain/intakeHistory'
import { computeStock } from '../../domain/stock'

const firstDate = '0001-01-01'
const weekdays = ['일', '월', '화', '수', '목', '금', '토']
const marks = { taken: '✓', partial: '◐', missed: '✗' }
const labels = { taken: '복용 완료', partial: '일부 복용', missed: '빠진 날' }
const formatAmount = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 12 }).format

function validDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= firstDate && localDate(new Date(value + 'T12:00:00')) === value
}

function loadStart(key: string, fallback: string, today: string) {
  try {
    const date = localStorage.getItem(key)
    if (date && validDate(date) && date <= today) return date
  } catch {
    return fallback
  }
  return fallback
}

export default function IntakeHistory({ name, id, group, members, events, today, onClose, onToggle }: {
  name: string
  id: string
  group: boolean
  members: Medication[]
  events: StockEvent[]
  today: string
  onClose: () => void
  onToggle: (date: string, taken: boolean) => Promise<void>
}) {
  const key = `haru-manager:history-start:${group ? 'group' : 'medication'}:${id}`
  const [savedStart, setSavedStart] = useState(() => loadStart(key, defaultHistoryStart(members, today), today))
  const [selectedEnd, setSelectedEnd] = useState<string>()
  const [selectedMonth, setSelectedMonth] = useState<string>()
  const [saving, setSaving] = useState(false)
  const end = selectedEnd && selectedEnd < today ? selectedEnd : today
  const start = savedStart <= end ? savedStart : end
  const month = selectedMonth ?? end.slice(0, 7)
  const { weekday, days } = monthDays(month)
  const history = useMemo(() => createIntakeHistory(members, events, group), [members, events, group])
  const summary = useMemo(() => summarizeIntake(start, end, today, date => history(date).status), [start, end, today, history])

  function changeStart(value: string) {
    if (!validDate(value) || value > end) return
    setSavedStart(value)
    try {
      localStorage.setItem(key, value)
    } catch {
      // The selected date still works for this session.
    }
  }

  function changeEnd(value: string) {
    if (!validDate(value) || value < start || value > today) return
    setSelectedEnd(value === today ? undefined : value)
    setSelectedMonth(undefined)
  }

  function moveMonth(direction: -1 | 1) {
    const edge = direction === -1 ? days[0] : days[days.length - 1]
    setSelectedMonth(shiftDate(edge, direction).slice(0, 7))
  }

  async function toggle(date: string, taken: boolean) {
    setSaving(true)
    try {
      await onToggle(date, taken)
    } finally {
      setSaving(false)
    }
  }

  return <div className="stack">
    <button className="justify-self-start" onClick={onClose}>‹ 돌아가기</button>
    <section className="panel stack">
      <h2 className="wrap">{name} · 복용 기록</h2>
      <div className="history-dates">
        <label>시작일<input type="date" min={firstDate} max={end} value={start} onChange={event => changeStart(event.target.value)} /></label>
        <label>종료일<input type="date" min={start} max={today} value={end} onChange={event => changeEnd(event.target.value)} /></label>
      </div>
      <button className="justify-self-start" onClick={() => changeEnd(today)}>오늘</button>
      <div aria-live="polite">
        <p className="stock">총 {summary.total}일 중 {summary.taken}일 복용 ({summary.percent}%)</p>
        <p className="muted">빠진 날 {summary.missed.length}일 · 일부 복용 {summary.partial}일</p>
        {summary.todayPending && <p className="muted">오늘은 아직 체크 전</p>}
      </div>
    </section>
    <section className="panel stack calendar-panel" aria-label="복용 달력">
      <div className="date-controls">
        <button aria-label="이전 달" disabled={month <= '0001-01'} onClick={() => moveMonth(-1)}>‹</button>
        <h3 className="calendar-month">{Number(month.slice(0, 4))}년 {Number(month.slice(5))}월</h3>
        <button aria-label="다음 달" disabled={month >= today.slice(0, 7)} onClick={() => moveMonth(1)}>›</button>
      </div>
      <div className="intake-calendar">
        {weekdays.map(day => <span key={day} className="muted">{day}</span>)}
        {Array.from({ length: weekday }, (_, index) => <span key={index} />)}
        {days.map(date => {
          const { status, eligible } = history(date)
          const inRange = date >= start && date <= end
          const pending = date === today && summary.todayPending
          const description = inRange ? (pending ? '아직 체크 전' : labels[status]) : '선택 범위 밖'
          return <button key={date} data-date={date} data-status={inRange && !pending ? status : undefined}
            className={inRange ? undefined : 'outside-range'}
            aria-label={`${date} ${description}`}
            aria-pressed={status === 'taken'}
            disabled={saving || date > today || eligible === 0 || (!group && members[0]?.archived)}
            onClick={() => void toggle(date, status !== 'taken')}>
            <span>{Number(date.slice(8))}</span>
            <span aria-hidden="true">{inRange && !pending ? marks[status] : '·'}</span>
          </button>
        })}
      </div>
    </section>
    <section className="panel stack">
      <h3>빠진 날</h3>
      {summary.missed.length ? <ul className="actions">{summary.missed.map(date =>
        <li key={date}><time dateTime={date}>{shortDate(date)}</time></li>
      )}</ul> : <p className="muted">빠진 날이 없습니다.</p>}
    </section>
    <section className="panel stack" aria-label="남은 수량">
      <h3>남은 수량</h3>
      {members.filter(member => !group || !member.archived).map(member =>
        <p key={member.id} className="wrap">{member.name} · 남은 {formatAmount(computeStock(events.filter(event => event.medicationId === member.id)))}{member.unit}</p>
      )}
    </section>
  </div>
}
