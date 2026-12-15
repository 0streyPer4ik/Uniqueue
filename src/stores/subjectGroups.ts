import { ref } from 'vue'
import { defineStore } from 'pinia'
import axios from 'axios'

export interface SubjectGroup {
  subject_group_id: number
  subject_group_name: string
  subject_group_level: number
  enabled: number
  subject_ids: number[]
}

export const SubjectGroupsStore = defineStore('subjectGroups', () => {
  const list = ref<SubjectGroup[]>([])
  const loaded = ref(false)
  const failed = ref(false)
  let pending: Promise<void> | null = null
  function load(): Promise<void> {
    if (pending) return pending
    loaded.value = false
    failed.value = false
    pending = (async () => {
      try {
        const { data } = await axios.get<SubjectGroup[]>('/subject-groups', { params: { pagination: 'false' } })
        if (!Array.isArray(data) || !data.every(s => s && Number.isSafeInteger(Number(s.subject_group_id)) && Number(s.subject_group_id) > 0 && typeof s.subject_group_name === 'string' && [1,2].includes(Number(s.subject_group_level)) && [0,1].includes(Number(s.enabled)) && Array.isArray(s.subject_ids) && s.subject_ids.every(id => Number.isSafeInteger(Number(id)) && Number(id) > 0))) throw new Error('Invalid subject groups')
        list.value = data.map(s => ({ ...s, subject_group_id: Number(s.subject_group_id), subject_group_level: Number(s.subject_group_level), enabled: Number(s.enabled), subject_ids: [...new Set(s.subject_ids.map(Number))] })).sort((a,b) => a.subject_group_id - b.subject_group_id)
        loaded.value = true
      } catch (error) {
        list.value = []
        failed.value = true
        console.error('Не удалось загрузить группы предметов', error)
      }
    })().finally(() => { pending = null })
    return pending
  }
  return { list, loaded, failed, load }
})
