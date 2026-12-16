<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import axios from 'axios'
import { ProfileStore, QuestionStore, SubjectsStore, TeachersStore } from '@/stores'

const props = defineProps<{ groupId: number }>()
const profile = ProfileStore(), questions = QuestionStore(), subjects = SubjectsStore(), teachers = TeachersStore()
const key = `akit.questionErrors.v1.${profile.getUser?.role}.${profile.getUser?.id}`
type Preferences = { dates?: string[]; minErrorPercent?: number; expanded?: Record<string, string[]> }
let saved: Preferences = {}
try { saved = JSON.parse(localStorage.getItem(key) || '{}') || {} } catch { /* defaults */ }
function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
const today = new Date()
const academicStart = new Date(today.getFullYear() - (today.getMonth() < 8 ? 1 : 0), 8, 1)
function validDates(value: unknown): value is string[] {
  return Array.isArray(value) && value.length === 2 && value.every(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) && value[0] <= value[1]
}
const dates = ref<string[] | null>(validDates(saved.dates) ? saved.dates : [localDate(academicStart), localDate(today)])
const minErrorPercent = ref<number>(typeof saved.minErrorPercent === 'number' && Number.isFinite(saved.minErrorPercent) ? Math.min(100, Math.max(0, saved.minErrorPercent)) : 0)
const expanded = ref<Record<string,string[]>>(saved.expanded && typeof saved.expanded === 'object' && !Array.isArray(saved.expanded) ? saved.expanded : {})
const expandedKeys = computed(() => {
  const values = expanded.value[String(props.groupId)]
  return Array.isArray(values) ? values.filter(v => typeof v === 'string') : []
})
watch([dates, expanded, minErrorPercent], () => {
  try { localStorage.setItem(key, JSON.stringify({ dates: dates.value, expanded: expanded.value, minErrorPercent: minErrorPercent.value })) } catch { /* storage unavailable */ }
}, { deep: true })
function recentDays(days: number, offset = 0): Date[] {
  const end = new Date()
  end.setHours(0, 0, 0, 0)
  end.setDate(end.getDate() - offset)
  const start = new Date(end)
  start.setDate(start.getDate() - days + 1)
  return [start, end]
}
const shortcuts = [
  { text: 'Сегодня', value: () => recentDays(1) },
  { text: 'Вчера', value: () => recentDays(1, 1) },
  { text: 'Неделя', value: () => recentDays(7) },
  { text: 'Месяц', value: () => recentDays(30) },
  { text: 'Текущий месяц', value: () => { const d = new Date(); return [new Date(d.getFullYear(),d.getMonth(),1),d] } },
  { text: 'Сентябрь–декабрь', value: () => { const d = new Date(); const year = d.getFullYear() - (d.getMonth() < 8 ? 1 : 0); return [new Date(year, 8, 1), new Date(year, 11, 31)] } },
  { text: 'Учебный год', value: () => { const d = new Date(); return [new Date(d.getFullYear() - (d.getMonth() < 8 ? 1 : 0), 8, 1), d] } },
]
type Aggregate = { question_id: number; answers: number; errors: number }
const results = ref<Aggregate[]>([]), loading = ref(false), error = ref(''), loaded = ref(false)
let requestNumber = 0
let controller: AbortController | undefined
async function load(): Promise<void> {
  const request = ++requestNumber
  controller?.abort()
  results.value = []; error.value = ''; loaded.value = false; loading.value = false
  if (!profile.canViewCompetenceMatrix || !Number.isInteger(props.groupId) || props.groupId <= 0 || !validDates(dates.value)) return
  const token = localStorage.getItem('authToken')
  if (!token) { error.value = 'Необходимо войти в систему.'; return }
  controller = new AbortController()
  loading.value = true
  try {
    const response = await axios.get<Aggregate[]>('/analytic/question-error-summary', {
      params: { group_id: props.groupId, from: dates.value[0], to: dates.value[1] },
      headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
    })
    if (request !== requestNumber) return
    if (!Array.isArray(response.data)) throw new Error('Invalid response')
    results.value = response.data.map(r => ({ question_id: Number(r.question_id), answers: Number(r.answers), errors: Number(r.errors) }))
      .filter(r => Number.isInteger(r.question_id) && r.question_id > 0 && Number.isInteger(r.answers) && r.answers > 0 && Number.isInteger(r.errors) && r.errors >= 0 && r.errors <= r.answers)
    loaded.value = true
  } catch (e: unknown) {
    if (request !== requestNumber) return
    const status = axios.isAxiosError(e) ? e.response?.status : undefined
    error.value = status === 401 || status === 403 ? 'Нет доступа к статистике ошибок. Проверьте авторизацию.' : `Не удалось загрузить статистику ошибок${status ? ` (HTTP ${status})` : ''}.`
  } finally { if (request === requestNumber) loading.value = false }
}
watch([() => props.groupId, dates, () => profile.canViewCompetenceMatrix], () => { void load() }, { immediate: true, deep: true })
onBeforeUnmount(() => { ++requestNumber; controller?.abort() })

type Row = { key: string; kind: 'teacher' | 'subject' | 'question' | 'openQuestions'; name: string; answers: number; errors: number; questionId?: number; questionType?: number; hidden?: boolean; children?: Row[] }
const percent = (r: Row) => r.answers ? r.errors / r.answers * 100 : 0
const percentLabel = (r: Row) => percent(r).toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'
const labelSort = (a: Row, b: Row) => a.name.localeCompare(b.name, 'ru', { numeric: true })
function questionText(content: { description?: string; qDescription?: string[] } | undefined): string {
  const text = content?.description || content?.qDescription?.join(' · ') || ''
  return text.replace(/<svg\b[\s\S]*?<\/svg>/gi, '[график]').replace(/<\/?(?:p|div|span|br|b|strong|i|em|table|tr|td|th|ul|ol|li)(?:\s[^>]*)?\s*\/?>/gi,' ').replace(/\s+/g,' ').trim()
}
const allRows = computed<Row[]>(() => {
  const questionById = new Map(questions.list.map(q => [Number(q.id), q]))
  const subjectById = new Map(subjects.list.map(s => [Number(s.id), s]))
  const teacherById = new Map(teachers.list.map(t => [Number(t.teacher_id), t]))
  const teacherRows = new Map<string,Row>(), subjectRows = new Map<string,Row>()
  for (const result of results.value) {
    const q = questionById.get(result.question_id)
    const s = q ? subjectById.get(Number(q.id_subject)) : undefined
    const teacherId = s?.teacher == null ? null : Number(s.teacher)
    const teacher = teacherId === null ? undefined : teacherById.get(teacherId)
    const teacherKey = `t:${teacherId ?? 'unknown'}`
    let t = teacherRows.get(teacherKey)
    if (!t) {
      t = { key: teacherKey, kind:'teacher', name: teacher ? [teacher.f,teacher.i,teacher.o].filter(Boolean).join(' ') : teacherId === null ? 'Преподаватель не указан' : `Преподаватель ID ${teacherId}`, answers:0, errors:0, children:[] }
      teacherRows.set(teacherKey,t)
    }
    const subjectKey = `${teacherKey}:s:${q?.id_subject ?? 'unknown'}`
    let sr = subjectRows.get(subjectKey)
    if (!sr) {
      sr = { key:subjectKey, kind:'subject', name:s?.name_subject || (q ? `Предмет ID ${q.id_subject}` : 'Предмет не определён'), hidden: s ? Number(s.enabled) !== 1 : undefined, answers:0, errors:0, children:[] }
      subjectRows.set(subjectKey,sr); t.children!.push(sr)
    }
    sr.children!.push({ key:`q:${result.question_id}`, kind:'question', name:questionText(q?.content) || 'Текст вопроса отсутствует в справочнике', questionId:result.question_id, questionType:Number(q?.id_question_type), answers:result.answers, errors:result.errors, hidden:sr.hidden })
    for (const row of [sr,t]) { row.answers += result.answers; row.errors += result.errors }
  }
  for (const t of teacherRows.values()) {
    t.children!.sort((a,b) => Number(!!a.hidden)-Number(!!b.hidden) || percent(b)-percent(a) || labelSort(a,b))
    for (const s of t.children!) {
      const sorted = s.children!.sort((a,b) => percent(b)-percent(a) || b.answers-a.answers || (a.questionId ?? 0)-(b.questionId ?? 0))
      const open = sorted.filter(q => q.questionType === 4 || q.questionType === 5)
      s.children = sorted.filter(q => q.questionType !== 4 && q.questionType !== 5)
      if (open.length) {
        s.children.push({ key:`${s.key}:open`, kind:'openQuestions', name:`Вопросы типов 4 и 5 (${open.length})`, hidden:s.hidden,
          answers:open.reduce((sum,q)=>sum+q.answers,0), errors:open.reduce((sum,q)=>sum+q.errors,0), children:open })
      }
    }
  }
  return [...teacherRows.values()].sort(labelSort)
})
const threshold = computed(() => Math.min(100, Math.max(0, Number(minErrorPercent.value) || 0)))
function filterRows(list: Row[]): Row[] {
  const visible: Row[] = []
  for (const row of list) {
    if (row.kind === 'question') {
      if (percent(row) >= threshold.value) visible.push(row)
    } else {
      const children = filterRows(row.children ?? [])
      if (children.length) visible.push({ ...row, children })
    }
  }
  return visible
}
const rows = computed(() => filterRows(allRows.value))
const visibleCount = computed(() => results.value.filter(r => r.errors / r.answers * 100 >= threshold.value).length)
const totals = computed(() => results.value.reduce((acc,r) => ({ answers: acc.answers+r.answers, errors:acc.errors+r.errors }),{answers:0,errors:0}))
const missingCount = computed(() => {
  const known = new Set(questions.list.map(q=>Number(q.id)))
  const subjectIds = new Set(subjects.list.map(s=>Number(s.id)))
  const mapped = new Set(questions.list.filter(q=>subjectIds.has(Number(q.id_subject))).map(q=>Number(q.id)))
  return results.value.filter(r=>!known.has(r.question_id)||!mapped.has(r.question_id)).length
})
function expandChanged(row: Row, isExpanded: boolean): void {
  const values = new Set(expandedKeys.value)
  if (isExpanded) values.add(row.key); else values.delete(row.key)
  expanded.value[String(props.groupId)] = [...values]
}
function expandableKeys(list: Row[]): string[] {
  return list.flatMap(row => row.children?.length ? [row.key, ...expandableKeys(row.children)] : [])
}
function expandAll(): void { expanded.value[String(props.groupId)] = expandableKeys(rows.value) }
function collapseAll(): void { expanded.value[String(props.groupId)] = [] }
function rowClass({row}: {row: Row}): string { return `error-${row.kind}${row.hidden ? ' error-hidden' : ''}` }
</script>

<template>
  <section class="question-errors">
    <div class="error-toolbar">
      <span>Период:</span>
      <el-date-picker v-model="dates" size="small" type="daterange" unlink-panels start-placeholder="Начало" end-placeholder="Окончание" format="DD.MM.YYYY" value-format="YYYY-MM-DD" :shortcuts="shortcuts" :clearable="false" />
      <el-button size="small" :loading="loading" :disabled="!validDates(dates)" @click="load">Обновить</el-button>
      <label class="error-threshold">
        <span>Ошибки от, %:</span>
        <el-input-number v-model="minErrorPercent" :min="0" :max="100" :step="5" :precision="0" size="small" controls-position="right" aria-label="Минимальный процент ошибок" />
      </label>
      <el-button-group v-if="rows.length">
        <el-button size="small" @click="expandAll">Раскрыть все</el-button>
        <el-button size="small" @click="collapseAll">Свернуть все</el-button>
      </el-button-group>
      <span v-if="loaded" class="error-totals">Вопросов: {{ visibleCount }} / {{ results.length }} · Ответов: {{ totals.answers }} · Ошибок: {{ totals.errors }}</span>
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
    <el-alert v-if="loaded && missingCount" :title="`Не найдены данные справочника для ${missingCount} вопросов. Проверьте загрузку всех предметов и вопросов.`" type="warning" :closable="false" show-icon />
    <div v-loading="loading" class="error-results">
      <el-empty v-if="!rows.length && !error && !loading" :description="!validDates(dates) ? 'Выберите период' : results.length ? 'Нет вопросов с выбранным процентом ошибок' : 'За указанный период нет ответов из попыток с результатом не менее 50%'" />
      <el-table v-if="rows.length" :data="rows" :key="groupId" row-key="key" :expand-row-keys="expandedKeys" :tree-props="{ children: 'children' }" @expand-change="expandChanged" :row-class-name="rowClass" border size="small">
        <el-table-column label="Преподаватель / предмет / вопрос" min-width="320">
          <template #default="{row}">
            <span v-if="row.kind === 'question'" class="question-id">№ {{ row.questionId }} · </span>
            <span>{{ row.name }}</span>
            <el-tag v-if="row.kind === 'subject' && row.hidden" size="small" effect="plain" type="info" class="hidden-label">Скрыт</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="answers" label="Ответов" width="85" align="right" />
        <el-table-column prop="errors" label="Ошибок" width="85" align="right" />
        <el-table-column label="% ошибок" width="180">
          <template #default="{row}">
            <div class="error-percentage" :title="`${row.errors} / ${row.answers}`">
              <div class="error-track" aria-hidden="true"><div class="error-fill" :style="{ width: `${percent(row)}%` }" /></div>
              <span>{{ percentLabel(row) }}</span>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <p class="error-hint">По завершённым попыткам всех типов с результатом не менее 50% за период включительно. Учитываются сохранённые результаты ответов, включая повторные попытки. Активные предметы идут первыми, скрытые — в конце. Предметы и вопросы отсортированы по убыванию доли ошибок; вопросы типов 4 и 5 выделены в отдельную группу. Порог скрывает только строки вопросов; общие показатели рассчитаны по всем ответам за период.</p>
  </section>
</template>

<style scoped>
.question-errors { min-width:0; color:var(--color-text); font-size:13px; }
.error-toolbar { display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px; margin-bottom:8px; }
.error-toolbar :deep(.el-date-editor.el-date-editor--daterange) { width:260px; max-width:100%; flex:0 1 260px; box-sizing:border-box; }
.error-toolbar :deep(.el-button) { margin-left:0; }
.error-toolbar :deep(.el-button-group .el-button + .el-button) { margin-left:-1px; }
.error-threshold { display:inline-flex; align-items:center; gap:6px; white-space:nowrap; }
.error-threshold :deep(.el-input-number) { width:90px; }
.error-totals { margin-left:auto; font-size:12px; color:var(--el-text-color-secondary); }
.error-results { min-height:80px; }
.error-results :deep(.el-table .cell) { padding:0 6px; overflow-wrap:anywhere; }
.error-results :deep(.el-table__cell) { padding:3px 0; }
.error-results :deep(.error-teacher) { font-weight:600; --el-table-tr-bg-color:var(--color-background-soft); }
.error-results :deep(.error-subject) { font-weight:500; --el-table-tr-bg-color:var(--color-background-mute); }
.error-results :deep(.error-openQuestions) { font-weight:500; --el-table-tr-bg-color:var(--color-background-soft); }
.error-results :deep(.error-hidden) { color: #777; color:color-mix(in srgb,var(--color-text) 65%,var(--color-background)); --el-table-tr-bg-color:var(--color-background-mute); }
.error-results :deep(.error-hidden .cell) { color:inherit; }
.question-id { opacity:.75; white-space:nowrap; font-variant-numeric:tabular-nums; }
.hidden-label { margin-left:7px; }
.error-percentage { display:flex; align-items:center; gap:7px; font-variant-numeric:tabular-nums; }
.error-percentage span { width:52px; text-align:right; flex-shrink:0; }
.error-track { flex:1; height:8px; border-radius:3px; background:var(--color-border-hover); overflow:hidden; }
.error-fill { height:100%; background:#d56d66; border-radius:3px; }
.error-hint { margin:8px 0; font-size:12px; color:var(--el-text-color-secondary); }
</style>
