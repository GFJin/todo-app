import type { FormEvent } from 'react'
import { type Medication, type MedicationGroup } from '../../db'
import { saveGroup } from '../../db/groups'

export default function GroupForm({ group, groups, medications, onClose, run }: {
  group?: MedicationGroup
  groups: MedicationGroup[]
  medications: Medication[]
  onClose: () => void
  run: (action: () => Promise<unknown>) => void
}) {
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const name = String(data.get('name')).trim()
    if (!name) {
      const input = form.elements.namedItem('name') as HTMLInputElement
      input.setCustomValidity('묶음 이름을 입력해 주세요.')
      input.reportValidity()
      return
    }
    void run(async () => {
      await saveGroup(name, data.getAll('members').map(String), group?.id)
      onClose()
    })
  }

  return <form className="panel stack" onSubmit={save}>
    <h2>{group ? '묶음 수정' : '묶음 만들기'}</h2>
    <label>묶음 이름<input name="name" required defaultValue={group?.name}
      onInput={event => event.currentTarget.setCustomValidity('')} /></label>
    <fieldset>
      <legend>포함할 약</legend>
      {medications.length === 0 && <p className="muted">등록한 약이 없습니다.</p>}
      {medications.map(medication => {
        const otherGroup = groups.find(item => item.id === medication.groupId && item.id !== group?.id)
        return <label className="check-row" key={medication.id}>
          <input type="checkbox" name="members" value={medication.id} defaultChecked={!!group && medication.groupId === group.id} />
          <span>{medication.name}{medication.archived && ' (보관 중)'}{otherGroup && ` (${otherGroup.name}에서 이동)`}</span>
        </label>
      })}
    </fieldset>
    <div className="actions">
      <button className="primary" type="submit">저장</button>
      <button type="button" onClick={onClose}>취소</button>
    </div>
  </form>
}
