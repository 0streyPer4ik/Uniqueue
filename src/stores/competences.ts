import { ref } from 'vue'
import { defineStore } from 'pinia'
import axios from 'axios'
import type { CompetenceInterface } from '@/interfaces/QuestionInterface'

export const CompetencesStore = defineStore('competences', () => {
  const list = ref<CompetenceInterface[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const failed = ref(false)
  let pending: Promise<void> | null = null

  function load(): Promise<void> {
    if (pending) return pending
    loading.value = true
    loaded.value = false
    failed.value = false
    pending = (async () => {
      try {
        const { data } = await axios.get<CompetenceInterface[]>('/competences', {
          params: { pagination: 'false' },
        })
        if (!Array.isArray(data) || !data.every(c => c &&
          Number.isSafeInteger(Number(c.competence_id)) && Number(c.competence_id) > 0 &&
          typeof c.competence_name === 'string')) {
          throw new Error('Invalid competence catalog')
        }
        list.value = data.filter(c => [1, 2].includes(Number(c.competence_level)))
          .map(c => ({ ...c, competence_id: Number(c.competence_id), competence_level: Number(c.competence_level) }))
          .sort((a, b) => a.competence_level - b.competence_level ||
            a.competence_name.localeCompare(b.competence_name, 'ru', { numeric: true }))
        loaded.value = true
      } catch (error) {
        failed.value = true
        console.error('Не удалось загрузить справочник компетенций', error)
      } finally {
        loading.value = false
      }
    })().finally(() => { pending = null })
    return pending
  }

  function getByLevel(level: number | null): CompetenceInterface[] {
    return list.value.filter(c => c.competence_level === level)
  }

  return { list, loading, loaded, failed, load, getByLevel }
})
