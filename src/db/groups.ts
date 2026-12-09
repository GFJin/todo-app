import { db } from '.'

export async function saveGroup(name: string, memberIds: string[], groupId?: string) {
  await db.transaction('rw', db.groups, db.medications, async () => {
    const id = groupId ?? crypto.randomUUID()
    if (groupId) {
      if (!await db.groups.update(id, { name })) throw new Error('복용 묶음을 찾을 수 없습니다.')
    } else {
      await db.groups.add({ id, name, createdAt: Date.now() })
    }

    const members = new Set(memberIds)
    await db.medications.where({ groupId: id }).filter(medication => !members.has(medication.id))
      .modify(medication => { delete medication.groupId })
    await db.medications.bulkUpdate(memberIds.map(key => ({ key, changes: { groupId: id } })))
  })
}

export async function deleteGroup(id: string) {
  await db.transaction('rw', db.groups, db.medications, async () => {
    await db.medications.where({ groupId: id }).modify(medication => { delete medication.groupId })
    await db.groups.delete(id)
  })
}
