import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Todo } from '../../db'
import { shortDate } from '../../domain/dates'

const filters = ['전체', '진행 중', '완료'] as const

export default function Todos({ today }: { today: string }) {
  const todos = useLiveQuery(() => db.todos.toArray())
  const [filter, setFilter] = useState<typeof filters[number]>('전체')
  const [editing, setEditing] = useState<Todo | null>(null)
  const [error, setError] = useState('')

  async function change(action: () => Promise<unknown>) {
    setError('')
    try {
      await action()
    } catch {
      setError('할 일을 저장하지 못했습니다. 다시 시도해 주세요.')
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const title = String(data.get('title')).trim()
    if (!title) {
      setError('제목을 입력해 주세요.')
      return
    }
    const fields = {
      title,
      memo: String(data.get('memo')).trim() || undefined,
      dueDate: String(data.get('dueDate')) || undefined,
    }
    void change(async () => {
      if (editing) await db.todos.update(editing.id, fields)
      else await db.todos.add({ ...fields, id: crypto.randomUUID(), done: false, createdAt: Date.now() })
      form.reset()
      setEditing(null)
    })
  }

  const visible = todos?.filter(todo => filter === '전체' || todo.done === (filter === '완료'))
    .sort((a, b) => Number(a.done) - Number(b.done)
      || (a.dueDate ?? '\uffff').localeCompare(b.dueDate ?? '\uffff')
      || a.createdAt - b.createdAt)

  return <div className="stack">
    <form key={editing?.id ?? 'new'} onSubmit={save} className="panel stack">
      <label>제목<input name="title" required defaultValue={editing?.title} placeholder="할 일 입력" /></label>
      <label>메모<input name="memo" defaultValue={editing?.memo} placeholder="선택 입력" /></label>
      <label>마감일<input name="dueDate" type="date" defaultValue={editing?.dueDate} /></label>
      <div className="actions">
        <button className="primary" type="submit">{editing ? '변경 저장' : '할 일 추가'}</button>
        {editing && <button type="button" onClick={() => setEditing(null)}>취소</button>}
      </div>
    </form>
    {error && <p role="alert" className="warning">{error}</p>}
    <div className="actions" aria-label="할 일 필터">
      {filters.map(item => <button key={item} aria-pressed={item === filter} onClick={() => setFilter(item)}>{item}</button>)}
    </div>
    {visible?.length === 0 && <p className="empty">표시할 할 일이 없습니다.</p>}
    {visible?.map(todo => <article className="panel stack" key={todo.id}>
      <label className="check-row">
        <input type="checkbox" checked={todo.done} onChange={event => {
          const done = event.currentTarget.checked
          void change(() => db.todos.update(todo.id, { done, completedAt: done ? Date.now() : undefined }))
        }} />
        <span className={todo.done ? 'done' : ''}>{todo.title}</span>
      </label>
      {todo.memo && <p className="wrap">{todo.memo}</p>}
      {todo.dueDate && <p className={!todo.done && todo.dueDate < today ? 'warning' : 'muted'}>
        마감 {shortDate(todo.dueDate)}
      </p>}
      <div className="actions">
        <button onClick={() => {
          setEditing(todo)
          window.scrollTo({ top: 0 })
        }}>수정</button>
        <button className="danger" onClick={() => {
          if (window.confirm('이 할 일을 삭제할까요?')) void change(async () => {
            await db.todos.delete(todo.id)
            if (editing?.id === todo.id) setEditing(null)
          })
        }}>삭제</button>
      </div>
    </article>)}
    <button className="danger" disabled={!todos?.some(todo => todo.done)} onClick={() => {
      if (window.confirm('완료한 할 일을 모두 삭제할까요?')) void change(async () => {
        await db.todos.filter(todo => todo.done).delete()
        if (editing?.done) setEditing(null)
      })
    }}>완료 항목 일괄 삭제</button>
  </div>
}
