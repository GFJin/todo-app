import { useRef, useState, type ChangeEvent } from 'react'
import { exportBackup, parseBackup, restoreBackup } from '../../db/backup'
import { localDate } from '../../domain/dates'
import { version } from '../../../package.json'

export default function Settings() {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function download() {
    setBusy(true)
    setMessage('')
    try {
      const file = new Blob([JSON.stringify(await exportBackup(), null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = `하루-관리-${localDate()}.json`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setMessage('백업 파일 다운로드를 시작했습니다.')
    } catch {
      setMessage('데이터를 내보내지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const picker = event.currentTarget
    const file = picker.files?.[0]
    picker.value = ''
    if (!file) return
    setBusy(true)
    setMessage('')
    try {
      const backup = parseBackup(await file.text())
      if (!window.confirm(`현재 데이터를 백업 파일의 할 일 ${backup.todos.length}개, 약 ${backup.medications.length}개, 복용 묶음 ${backup.groups.length}개, 이력 ${backup.stockEvents.length}건으로 덮어쓸까요?`)) return
      await restoreBackup(backup)
      setMessage('백업 데이터를 가져왔습니다.')
    } catch {
      setMessage('가져오기에 실패했습니다. 내보낸 JSON 파일인지 확인해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="stack">
    <section className="panel stack">
      <h2>데이터 백업</h2>
      <p className="muted">할 일과 복용 기록은 이 기기의 브라우저에 저장됩니다.</p>
      <button className="primary" onClick={() => void download()} disabled={busy}>JSON 내보내기</button>
      <button onClick={() => input.current?.click()} disabled={busy}>JSON 가져오기</button>
      <input hidden ref={input} type="file" accept=".json,application/json" onChange={event => void upload(event)} />
      {message && <p role="status">{message}</p>}
    </section>
    <p className="muted">앱 버전 {version}</p>
  </div>
}
