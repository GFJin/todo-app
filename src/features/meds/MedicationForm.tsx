import type { FormEvent } from 'react'
import { units, type Medication, type MedicationGroup } from '../../db'
import { addMedication, updateMedication } from '../../db/medications'

function clearValidity(event: FormEvent<HTMLInputElement>) {
  event.currentTarget.setCustomValidity("")
}

export default function MedicationForm({ medication, groups, onClose, run }: {
  medication?: Medication
  groups: MedicationGroup[]
  onClose: () => void
  run: (action: () => Promise<unknown>) => void
}) {
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name')).trim()
    const fields = {
      name,
      groupId: String(data.get("groupId")) || undefined,
      unit: data.get("unit") as Medication["unit"],
      dosePerIntake: Number(data.get("dose")),
      lowStockDays: Number(data.get("low")),
    }
    if (!name || fields.dosePerIntake <= 0) {
      const input = event.currentTarget.elements.namedItem(!name ? "name" : "dose") as HTMLInputElement
      input.setCustomValidity(!name ? "약 이름을 입력해 주세요." : "1회 복용량은 0보다 커야 합니다.")
      input.reportValidity()
      return
    }
    run(async () => {
      if (medication) await updateMedication(medication.id, fields)
      else await addMedication(fields, Number(data.get('initial')))
      onClose()
    })
  }

  return <form onSubmit={save} className="panel stack">
    <h2>{medication ? '약 정보 수정' : '약 추가'}</h2>
    <label>약 이름<input name="name" onInput={clearValidity} required defaultValue={medication?.name} /></label>
    <label>단위<select name="unit" defaultValue={medication?.unit ?? '정'}>
      {units.map(unit => <option key={unit}>{unit}</option>)}
    </select></label>
    <label>묶음<select name="groupId" defaultValue={medication?.groupId ?? ""}>
      <option value="">없음</option>
      {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
    </select></label>
    <label>1회 복용량<input name="dose" onInput={clearValidity} type="number" min="0" step="any" required defaultValue={medication?.dosePerIntake ?? 1} /></label>
    {!medication && <label>초기 수량<input name="initial" type="number" min="0" step="any" required /></label>}
    <label>부족 표시 기준 (일)<input name="low" type="number" min="0" step="1" required defaultValue={medication?.lowStockDays ?? 7} /></label>
    <div className="actions"><button className="primary" type="submit">저장</button><button onClick={onClose} type="button">취소</button></div>
  </form>
}
