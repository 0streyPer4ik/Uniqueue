<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import axios from 'axios'
import { QuestionStore, SubjectsStore, ProfileStore, TeachersStore } from '../stores'
import TestingComponent from '../components/Testing.vue'
import type { QuestionInterface } from '@/interfaces/QuestionInterface'
import { isAttemptType, validAttemptId } from '@/interfaces/AttemptType'
import type { AttemptType } from '@/interfaces/AttemptType'

const route = useRoute()
const questionsStore = QuestionStore()
const subjectsStore = SubjectsStore()
const profileStore = ProfileStore()
const teachersStore = TeachersStore()
const attemptType = computed<AttemptType | null>(() => {
  if (route.name === 'show-testing-mix') return 'mix'
  const value = route.params.attempt_type ?? (route.name === 'show-subject' ? 'subject' : '')
  return isAttemptType(value) ? value : null
})
const attemptId = computed(() => {
  if (route.name === 'show-testing-mix') return 0
  const value = route.params.attempt_type_id ?? route.params.id
  return typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN
})
const valid = computed(() => attemptType.value !== null && validAttemptId(attemptType.value, attemptId.value))
const scopeLevel = computed(() => {
  const value = route.params.education_level ?? route.query.education_level
  if (value === undefined) return null
  return value === '1' || value === '2' ? Number(value) : NaN
})
const scopeValid = computed(() => scopeLevel.value === null || Number.isFinite(scopeLevel.value))
const competenceIds = ref<Set<number> | null>(null)
const loadError = ref('')
const loading = ref(false)
const sessionKey = computed(() => JSON.stringify([attemptType.value, attemptId.value, scopeLevel.value]))

// Contract for the backend: array of question IDs linked to the requested competence.
// Never fall back to all questions if this request fails.
watch(sessionKey, async (_, __, onCleanup) => {
  let cancelled = false
  const controller = new AbortController()
  onCleanup(() => { cancelled = true; controller.abort() })
  competenceIds.value = null
  loadError.value = ''
  loading.value = false
  if (!valid.value || !scopeValid.value || attemptType.value !== 'competence') return
  loading.value = true
  try {
    const { data } = await axios.get<unknown>(`/competences/${attemptId.value}/question-ids`, { signal: controller.signal })
    if (!Array.isArray(data) || !data.every(id => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)) {
      throw new Error('Invalid question ID list')
    }
    if (!cancelled) competenceIds.value = new Set<number>(data)
  } catch (error) {
    if (!cancelled) {
      console.error('Ошибка загрузки вопросов компетенции:', error)
      loadError.value = 'Не удалось загрузить вопросы компетенции.'
    }
  } finally {
    if (!cancelled) loading.value = false
  }
}, { immediate: true, flush: 'sync' })

const eligibleSubjects = computed(() => subjectsStore.list.filter(subject => {
  if (Number(subject.enabled) !== 1) return false
  // Используем семестр группы с резервным значением 10 из ProfileStore.
  const currentSemester = Number(profileStore.group.semestr)
  const semester = Number(subject.semestr)
  if (!Number.isInteger(currentSemester) || currentSemester < 1 ||
    !Number.isInteger(semester) || semester < 1 || semester >= currentSemester) return false
  if (scopeLevel.value !== null && Number(subject.education_level) !== scopeLevel.value) return false
  switch (attemptType.value) {
    case 'subject': return Number(subject.id) === attemptId.value
    case 'teacher': return Number(subject.teacher) === attemptId.value
    case 'mix':
    case 'competence': return true
    default: return false
  }
}))
function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j]!, arr[i]!]
  }
  return arr
}
const candidates = computed(() => {
  if (!valid.value || !scopeValid.value || loading.value || loadError.value) return []
  const allowed = new Set(eligibleSubjects.value.map(s => Number(s.id)))
  return questionsStore.list.filter(q => allowed.has(Number(q.id_subject)) &&
    (attemptType.value !== 'competence' || competenceIds.value?.has(Number(q.id))))
})
// An edge represents an integer quota above the mandatory minimum.
// Its marginal cost is the increase in the squared number of selected questions.
// Reverse residual edges allow previously assigned quotas to be rebalanced.
type QuotaEdge = {
  base: number
  capacity: number
  extra: number
  weight: number
}
type QuotaLink = {
  from: number
  to: number
  direction: 1 | -1
  edge: QuotaEdge
}
type QuestionPool = {
  subjectId: number
  typeId: number
  questions: QuestionInterface[]
  quota?: QuotaEdge
}

function selectQuestions(selected: QuestionInterface[]): QuestionInterface[] {
  // Preserve the full question list for individual subjects and competences.
  if (attemptType.value === 'subject' || attemptType.value === 'competence') return [...selected]
  if (!selected.length) return []

  // Group by subject and question type, never by the original order in the store.
  const poolMap = new Map<string, QuestionPool>()
  const seen = new Set<number>()
  for (const q of selected) {
    const id = Number(q.id)
    if (seen.has(id)) continue
    seen.add(id)
    const subjectId = Number(q.id_subject)
    const typeId = Number(q.id_question_type)
    const key = `${subjectId}:${typeId}`
    const pool = poolMap.get(key)
    if (pool) pool.questions.push(q)
    else poolMap.set(key, { subjectId, typeId, questions: [q] })
  }
  const pools = shuffle([...poolMap.values()])
  if (!pools.length) return []

  const subjectIds = shuffle([...new Set(pools.map(p => p.subjectId))])
  const typeIds = shuffle([...new Set(pools.map(p => p.typeId))])
  const totalAvailable = seen.size
  // Keep the previous average test size unless it cannot cover all nonempty
  // subject/type combinations. At least one question from each is mandatory.
  const targetTotal = Math.min(totalAvailable, Math.max(
    Math.round(totalAvailable / subjectIds.length), pools.length
  ))
  const extraTotal = targetTotal - pools.length

  if (extraTotal > 0) {
    // Min-cost integer flow: source -> subjects -> question types -> sink.
    // Primary objective: balance the totals per subject AND per question type.
    // Secondary objective: balance quotas within the individual combinations.
    const source = 0
    const subjectNodes = new Map(subjectIds.map((id, i) => [id, i + 1]))
    const typeNodes = new Map(typeIds.map((id, i) => [id, subjectIds.length + i + 1]))
    const sink = subjectIds.length + typeIds.length + 1
    const graph: QuotaLink[][] = Array.from({ length: sink + 1 }, () => [])
    // Any improvement of the primary integer objective outweighs the entire
    // possible difference of the secondary squared-quota objective.
    const primaryWeight = targetTotal * targetTotal + 1

    function addEdge(from: number, to: number, base: number,
      capacity: number, weight: number): QuotaEdge {
      const edge: QuotaEdge = { base, capacity: Math.min(capacity, extraTotal), extra: 0, weight }
      graph[from]!.push({ from, to, direction: 1, edge })
      graph[to]!.push({ from: to, to: from, direction: -1, edge })
      return edge
    }

    for (const id of subjectIds) {
      const available = pools.filter(p => p.subjectId === id)
      addEdge(source, subjectNodes.get(id)!, available.length,
        available.reduce((sum, p) => sum + p.questions.length - 1, 0), primaryWeight)
    }
    for (const pool of pools) {
      pool.quota = addEdge(subjectNodes.get(pool.subjectId)!, typeNodes.get(pool.typeId)!,
        1, pool.questions.length - 1, 1)
    }
    for (const id of typeIds) {
      const available = pools.filter(p => p.typeId === id)
      addEdge(typeNodes.get(id)!, sink, available.length,
        available.reduce((sum, p) => sum + p.questions.length - 1, 0), primaryWeight)
    }

    // Successive shortest augmenting paths on the residual graph. Negative
    // reverse costs are intentional: they can improve earlier allocations.
    for (let assigned = 0; assigned < extraTotal; assigned++) {
      // Random tie-breaking, independent of the order of subjects and types.
      for (const links of graph) shuffle(links)
      const distance = Array<number>(graph.length).fill(Infinity)
      const previous = Array<QuotaLink | undefined>(graph.length).fill(undefined)
      const queued = Array<boolean>(graph.length).fill(false)
      const queue: number[] = [source]
      distance[source] = 0
      queued[source] = true
      for (let head = 0; head < queue.length; head++) {
        const node = queue[head]!
        queued[node] = false
        if (node === sink) continue
        for (const link of graph[node]!) {
          const { edge, direction, to } = link
          if (to === source || (direction === 1 ? edge.extra >= edge.capacity : edge.extra <= 0)) continue
          const current = edge.base + edge.extra
          const cost = direction * edge.weight * (2 * current + direction)
          const next = distance[node]! + cost
          if (next >= distance[to]!) continue
          distance[to] = next
          previous[to] = link
          if (!queued[to]) {
            queued[to] = true
            queue.push(to)
          }
        }
      }
      // The target is bounded by the bank size, so a path must exist.
      // Keep all mandatory pools even if unexpected data prevents an extra allocation.
      if (!previous[sink]) break
      for (let node = sink; node !== source;) {
        const link = previous[node]!
        link.edge.extra += link.direction
        node = link.from
      }
    }
  }

  // Uniform sampling without replacement inside each combination. All pools
  // are new arrays, so neither the store nor its question order is modified.
  const result: QuestionInterface[] = []
  for (const pool of pools) {
    const quota = 1 + (pool.quota?.extra ?? 0)
    shuffle(pool.questions)
    result.push(...pool.questions.slice(0, quota))
  }
  // Independent final shuffle: avoid blocks of the same subject/type in the UI.
  return shuffle(result)
}
// Freeze the selection for the duration of a test; store refreshes must not change its questions.
const sessionQuestions = ref<QuestionInterface[]>([])
watch(sessionKey, () => { sessionQuestions.value = [] }, { flush: 'sync' })
watch([candidates, sessionKey], ([list]) => {
  if (!sessionQuestions.value.length && list.length) sessionQuestions.value = selectQuestions(list)
}, { immediate: true })
const subjectIds = computed(() => [...new Set(sessionQuestions.value.map(q => Number(q.id_subject)))])
const title = computed(() => {
  switch (attemptType.value) {
    case 'mix': return 'Тестирование по всем предметам'
    case 'teacher': {
      const teacher = teachersStore.list.find(t => Number(t.teacher_id) === attemptId.value)
      const name = teacher ? [teacher.f, teacher.i, teacher.o].filter(Boolean).join(' ') : ''
      return `Тестирование по предметам преподавателя${name ? ': ' + name : ''}`
    }
    case 'subject': return 'Тестирование по предмету'
    case 'competenceGroup': return `Тестирование по группе компетенций №${attemptId.value}`
    case 'competence': return `Тестирование по компетенции №${attemptId.value}`
    default: return ''
  }
})
</script>

<template>
  <div class="container">
    <p v-if="!valid || !scopeValid">Некорректный тип тестирования или идентификатор.</p>
    <p v-else-if="attemptType === 'competenceGroup'">Тестирование по группе компетенций пока не доступно.</p>
    <p v-else-if="loading">Загрузка вопросов компетенции…</p>
    <p v-else-if="loadError">{{ loadError }}</p>
    <TestingComponent v-else-if="attemptType && sessionQuestions.length" :key="sessionKey"
      :attempt_type="attemptType" :attempt_type_id="attemptId" :test_title="title"
      :id_subjects="subjectIds" :questions="sessionQuestions" />
    <p v-else>Вопросы загружаются или отсутствуют для выбранного тестирования.</p>
  </div>
</template>
<style scoped>
.container { display: flex; gap: 20px; max-width: 1200px; margin: 0 auto; padding: 20px; }
@media (min-width: 360px) and (max-width: 768px) { .container { flex-direction: column; } }
</style>
