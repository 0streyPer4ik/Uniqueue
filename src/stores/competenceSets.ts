import { ref } from 'vue'
import { defineStore } from 'pinia'
import axios from 'axios'

export interface CompetenceSet {
  competence_set_id: number
  competence_set_name: string
  competence_set_level: number
  enabled: number
  competence_ids: number[]
}

export const CompetenceSetsStore = defineStore('competenceSets', () => {
  const list = ref<CompetenceSet[]>([])
  const loaded = ref(false)
  const failed = ref(false)
  let pending: Promise<void> | null = null
  function load(): Promise<void> {
    if (pending) return pending
    loaded.value = false
    failed.value = false
    pending = (async () => {
      try {
        const { data } = await axios.get<CompetenceSet[]>('/competence-sets', { params: { pagination: 'false' } })
        if (!Array.isArray(data) || !data.every(s => s && Number.isSafeInteger(Number(s.competence_set_id)) && Number(s.competence_set_id) > 0 && typeof s.competence_set_name === 'string' && [1,2].includes(Number(s.competence_set_level)) && [0,1].includes(Number(s.enabled)) && Array.isArray(s.competence_ids) && s.competence_ids.every(id => Number.isSafeInteger(Number(id)) && Number(id) > 0))) throw new Error('Invalid competence sets')
        list.value = data.map(s => ({ ...s, competence_set_id: Number(s.competence_set_id), competence_set_level: Number(s.competence_set_level), enabled: Number(s.enabled), competence_ids: [...new Set(s.competence_ids.map(Number))] })).sort((a,b) => a.competence_set_id - b.competence_set_id)
        loaded.value = true
      } catch (error) {
        list.value = []
        failed.value = true
        console.error('Не удалось загрузить наборы компетенций', error)
      }
    })().finally(() => { pending = null })
    return pending
  }
  return { list, loaded, failed, load }
})
