<script setup lang="ts">
import { ref, onMounted, computed, watch, shallowReactive } from "vue"
import { useRoute, useRouter } from "vue-router"
import type { MessageParams } from "element-plus"
import { GroupsStore, SubjectsStore, TeachersStore, CompetenceSetsStore, SubjectGroupsStore } from "../stores"
import { ElTable, ElTableColumn, ElMessage, ElCheckbox, ElButton } from "element-plus"
import axios from "axios"
import { CompetenceGroup, competenceGroupIds, isCompetenceGroup, competenceGroupName, isAttemptType } from "@/interfaces/AttemptType"

import type { StudentInterface, GroupInterface } from '../interfaces/QuestionInterface'

const route = useRoute()
const router = useRouter()

const subjectStore = SubjectsStore()
const groupStore = GroupsStore()
const teacherStore = TeachersStore()
const competenceSetsStore = CompetenceSetsStore()
const subjectGroupsStore = SubjectGroupsStore()

// Общие настройки и настройки отображения каждой группы хранятся отдельно.
const settingsKey = 'akit.analyticGroup.v1'
const readSettings = (key: string): Record<string, unknown> => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch { return {} }
}
const writeSettings = (key: string, value: object) => {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Хранилище может быть недоступно. */ }
}
const positiveId = (value: unknown): number | null => {
  if (typeof value !== 'number' && typeof value !== 'string') return null
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : null
}
const saved = readSettings(settingsKey)
const validDates = (value: unknown): value is string[] => Array.isArray(value) &&
  value.length === 2 && value.every(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d))) && value[0] <= value[1]
const groupId = ref<number | null>(null)
const dates = ref<string[] | null>(saved.dates === null ? null : validDates(saved.dates) ? saved.dates : ["2026-09-01", "2030-01-01"])
const calculationMethod = ref<"bestScore" | "latestScore">(saved.calculationMethod === 'latestScore' ? 'latestScore' : 'bestScore')
const selectedStudentId = ref<number>(0)
const showHiddenSubjects = ref(saved.showHiddenSubjects === true)

type Attempt = { id: number; date_finish: string; success_percent: number | null; attempt_type: string; attempt_type_id: number | string | null }
type StudentSummary = Pick<StudentInterface, "id" | "f" | "i"> & { studentAttempts: Attempt[] }

interface StudentsDataInterface {
  list: StudentSummary[]
  date: Date
  loading: boolean
}

const studentsGroupsData = shallowReactive<Record<number, StudentsDataInterface>>({})
const studentsGroupData = computed((): StudentSummary[] => {
  if (groupId.value === null || !studentsGroupsData[groupId.value]) {
    return []
  }
  const startDate = dates.value?.[0]
  const endDate = dates.value?.[1]
  return studentsGroupsData[groupId.value].list.map(student => {
    return {
      ...student,
      studentAttempts: student.studentAttempts.filter(attempt => {
        const attemptDate = attempt.date_finish?.slice(0, 10) || ''
        return !!attemptDate && (!startDate || attemptDate >= startDate) && (!endDate || attemptDate <= endDate)
      })
    }
  })
})

const groupedAndSortedGroups = computed(() => {
  const groupsMap: Record<string, GroupInterface[]> = {
    "очная": [],
    "заочная": [],
  }
  groupStore.list.forEach(group => {
    const mode = group.educationMode
    if (!groupsMap[mode]) {
      groupsMap[mode] = []
    }
    groupsMap[mode].push(group)
  })

  Object.keys(groupsMap).forEach(mode => {
    groupsMap[mode].sort((a, b) => a.academicGroup_year - b.academicGroup_year)
  })


  return Object.keys(groupsMap).map(mode => ({
    educationMode: mode,
    groups: groupsMap[mode]
  }))
})

// API должен возвращать attempt_type_id вместе с каждой попыткой.
type AttemptMap = Record<string, Attempt[]>
interface CellSummary { text: string; className: string; count: number }
interface TestColumn {
  key: string
  name: string
  disabled?: boolean
  title?: string
}
interface TableRow {
  student_id: string
  id?: number
  f?: string
  i?: string
  date?: string
  studentAttempts: Attempt[]
  attemptsByType: AttemptMap
  cells: Record<string, CellSummary>
  attemptsLabels?: boolean
  hasChildren?: boolean
}
const attemptKey = (attempt: Attempt): string | null => {
  const type = attempt.attempt_type
  if (!isAttemptType(type)) return null
  const raw = attempt.attempt_type_id
  if (raw == null || String(raw).trim() === '') return null
  const id = Number(raw)
  if (!Number.isInteger(id) || (type === 'mix' ? id !== 0 : id <= 0)) return null
  return `${type}:${id}`
}
const indexAttempts = (attempts: Attempt[]): AttemptMap => {
  const result: AttemptMap = {}
  for (const attempt of attempts) {
    const key = attemptKey(attempt)
    if (key) (result[key] ??= []).push(attempt)
  }
  return result
}
const observedKeys = computed(() => new Set(studentsGroupData.value.flatMap(student =>
  student.studentAttempts.map(attemptKey).filter((key): key is string => key !== null))))
const idsOf = (type: string): number[] => Array.from(observedKeys.value)
  .filter(key => key.startsWith(`${type}:`))
  .map(key => Number(key.split(':')[1])).sort((a, b) => a - b)
const unmappedCount = computed(() => studentsGroupData.value.reduce((sum, student) =>
  sum + student.studentAttempts.filter(attempt => !attemptKey(attempt)).length, 0))

// Метаданные группы могут отсутствовать в старом API /groups.
const selectedGroup = computed(() => groupStore.list.find(group => group.academicGroup_id === groupId.value) as (GroupInterface & { semestr?: number; education_level?: number | null }) | undefined)
const completedSemesters = computed(() => {
  const current = Number(selectedGroup.value?.semestr)
  const level = Number(selectedGroup.value?.education_level)
  if (!Number.isInteger(current) || current < 1 || ![1, 2].includes(level)) return []
  return Array.from({ length: Math.min(current - 1, level === 2 ? 4 : 8) }, (_, i) => i + 1)
})
const generalColumns = computed<TestColumn[]>(() => [
  { key: 'mix:0', name: 'Все', title: 'Все предметы' },
  ...[...new Set([...completedSemesters.value.filter(n => n % 2 === 0).map(n => n / 2), ...idsOf('course')])].sort((a,b) => a-b).map(n => ({ key: `course:${n}`, name: String(n), title: `Курс ${n}` })),
])
const semesterColumns = computed<TestColumn[]>(() => [...new Set([...completedSemesters.value, ...idsOf('semester')])].sort((a,b) => a-b).map(n => ({ key: `semester:${n}`, name: String(n), title: `Семестр ${n}` })))
const groupCompetences = computed(() => subjectStore.list
  .filter(s => Number(s.enabled) === 1 && Number(s.education_level) === Number(selectedGroup.value?.education_level) && Number(s.semestr) > 0 && Number(s.semestr) < Number(selectedGroup.value?.semestr))
  .flatMap(s => s.competences || []).filter(c => Number(c.competence_level) === Number(selectedGroup.value?.education_level)))
const competenceGroupColumns = computed<TestColumn[]>(() => {
  const names = new Set(groupCompetences.value.map(c => competenceGroupName(c.competence_name)))
  const observed = idsOf('competenceGroup')
  return [...competenceGroupIds().filter(id => names.has(CompetenceGroup[id]) || observed.includes(id)).map(id => ({ key: `competenceGroup:${id}`, name: CompetenceGroup[id] })),
    ...observed.filter(id => !isCompetenceGroup(id)).map(id => ({ key: `competenceGroup:${id}`, name: `Группа ${id}` }))]
})
const competenceColumns = computed<TestColumn[]>(() => idsOf('competence').map(id => ({ key: `competence:${id}`, name: groupCompetences.value.find(c => Number(c.competence_id) === id)?.competence_name || `Комп. ${id}`, title: `Компетенция ID ${id}` })))
// Однородные коды: ОПК-1,3,7,8 / ОПК-1+ОПК-3 → ОПК и 1,3,7,8.
// Для произвольных названий и смешанных префиксов сохраняем исходный текст.
const competenceSetHeader = (name: string): string[] => {
  const match = name.trim().match(/^(ОПК|ПК|УК|ОК)\s*[-–—]?\s*(\d+(?:\s*[,;+]\s*(?:(?:ОПК|ПК|УК|ОК)\s*[-–—]?\s*)?\d+)*)$/iu)
  if (!match) return [name]
  const prefix = match[1]!.toUpperCase()
  const parts = match[2]!.split(/[,;+]/).map(part => part.trim())
  const numbers: string[] = []
  for (const part of parts) {
    const code = part.match(/^(?:(ОПК|ПК|УК|ОК)\s*[-–—]?\s*)?(\d+)$/iu)
    if (!code || (code[1] && code[1].toUpperCase() !== prefix)) return [name]
    numbers.push(code[2]!)
  }
  return [prefix, numbers.join(',')]
}
const competenceSetColumns = computed<TestColumn[]>(() => {
  const level = Number(selectedGroup.value?.education_level)
  const observed = idsOf('competenceSet')
  const used = new Set(groupCompetences.value.map(c => Number(c.competence_id)))
  const sets = competenceSetsStore.list.filter(s => (s.competence_set_level === level && s.enabled === 1 && s.competence_ids.some(id => used.has(id))) || observed.includes(s.competence_set_id))
  return [...sets.map(s => ({ key: `competenceSet:${s.competence_set_id}`, name: s.competence_set_name, title: s.competence_set_name })),
    ...observed.filter(id => !sets.some(s => s.competence_set_id === id)).map(id => ({ key: `competenceSet:${id}`, name: `Набор ${id}` }))]
})
const subjectGroupColumns = computed<TestColumn[]>(() => {
  const level = Number(selectedGroup.value?.education_level)
  const current = Number(selectedGroup.value?.semestr)
  const observed = idsOf('subjectGroup')
  const eligible = new Set(subjectStore.list.filter(s => Number(s.enabled) === 1 && Number(s.education_level) === level && Number(s.semestr) > 0 && Number(s.semestr) < current).map(s => Number(s.id)))
  const groups = subjectGroupsStore.list.filter(g => (g.subject_group_level === level && g.enabled === 1 && g.subject_ids.some(id => eligible.has(id))) || observed.includes(g.subject_group_id))
  return [...groups.map(g => ({ key: `subjectGroup:${g.subject_group_id}`, name: g.subject_group_name, title: g.subject_group_name + ': ' + subjectStore.list.filter(s => g.subject_ids.includes(Number(s.id))).map(s => s.name_subject).join(', ') })),
    ...observed.filter(id => !groups.some(g => g.subject_group_id === id)).map(id => ({ key: `subjectGroup:${id}`, name: `Группа ${id}` }))]
})
const usingSubjectsListGroupedByTeacher = computed(() => {
  const groups = new Map<number | null, { key: string; name: string; columns: TestColumn[] }>()
  const ensure = (id: number | null) => {
    let group = groups.get(id)
    if (!group) {
      const teacher = teacherStore.list.find(t => t.teacher_id === id)
      group = { key: `teacher-group:${id}`, name: teacher?.f || (id === null ? 'Без преподавателя' : `Преподаватель ${id}`), columns: [] }
      if (id !== null) group.columns.push({ key: `teacher:${id}`, name: 'случайно' })
      groups.set(id, group)
    }
    return group
  }
  for (const id of idsOf('teacher')) ensure(id)
  // Предметы — в порядке первого появления попытки, как в исходной таблице.
  const subjectIds = Array.from(observedKeys.value)
    .filter(key => key.startsWith('subject:'))
    .map(key => Number(key.split(':')[1]))
  for (const id of subjectIds) {
    const subject = subjectStore.list.find(s => Number(s.id) === id)
    // Неизвестный предмет нельзя считать активным (справочник ещё не загружен или предмет удалён).
    if (!showHiddenSubjects.value && (!subject || Number(subject.enabled) !== 1)) continue
    ensure(subject?.teacher ?? null).columns.push({ key: `subject:${id}`, name: subject?.name_short || `Предмет ${id}`, title: subject?.name_subject })
  }
  // Преподаватели — в исходном порядке TeachersStore, без сортировки по ФИО.
  const ordered = [] as Array<{ key: string; name: string; columns: TestColumn[] }>
  for (const teacher of teacherStore.list) {
    const group = groups.get(teacher.teacher_id)
    if (group) {
      ordered.push(group)
      groups.delete(teacher.teacher_id)
    }
  }
  // Не теряем попытки преподавателей, отсутствующих в справочнике.
  return [...ordered, ...groups.values()]
})
const allColumnGroups = computed(() => [
  { key: 'general', name: 'По курсам', columns: generalColumns.value },
  { key: 'semesters', name: 'По семестрам', columns: semesterColumns.value },
  { key: 'competenceGroups', name: 'По группам компетенций', columns: competenceGroupColumns.value },
  { key: 'competences', name: 'Компетенции', columns: competenceColumns.value },
  { key: 'competenceSets', name: 'Наборы компетенций', columns: competenceSetColumns.value },
  { key: 'subjectGroups', name: 'Группы предметов', columns: subjectGroupColumns.value },
  ...usingSubjectsListGroupedByTeacher.value,
].filter(group => group.columns.length > 0))

// Скрываем только столбцы, не изменяя исходные результаты и число попыток.
const hiddenColumnGroups = ref<string[]>([])
const columnFilters = computed(() => [
  { key: 'general', name: 'Курсы', keys: ['general'] },
  { key: 'semesters', name: 'Семестры', keys: ['semesters'] },
  { key: 'competences', name: 'Компетенции', keys: ['competenceGroups', 'competences', 'competenceSets'] },
  { key: 'subjectGroups', name: 'Группы предметов', keys: ['subjectGroups'] },
  ...usingSubjectsListGroupedByTeacher.value.map(group => ({ key: group.key, name: group.name, keys: [group.key] })),
])
const isFilterChecked = (keys: string[]) => keys.every(key => !hiddenColumnGroups.value.includes(key))
const setFilter = (keys: string[], checked: boolean) => {
  const hidden = new Set(hiddenColumnGroups.value)
  for (const key of keys) {
    if (checked) hidden.delete(key)
    else hidden.add(key)
  }
  hiddenColumnGroups.value = Array.from(hidden)
}
const showAllColumns = () => { hiddenColumnGroups.value = [] }
const hideAllColumns = () => { hiddenColumnGroups.value = columnFilters.value.flatMap(filter => filter.keys) }
const columnGroups = computed(() => allColumnGroups.value.filter(group => !hiddenColumnGroups.value.includes(group.key)))
// Element Plus регистрирует вложенные столбцы при монтировании. При изменении
// состава столбцов пересоздаём таблицу, чтобы не оставались старые колонки.
const columnLayoutKey = computed(() => JSON.stringify(columnGroups.value.map(group =>
  [group.key, group.columns.map(column => column.key)])))
const columnByKey = computed(() => new Map(allColumnGroups.value.flatMap(g => g.columns.map(c => [c.key, c] as const))))
const EMPTY_CELL: CellSummary = { text: '', className: '', count: 0 }
const summarize = (attemptsByType: AttemptMap): Record<string, CellSummary> => {
  const cells: Record<string, CellSummary> = {}
  for (const [key, attempts] of Object.entries(attemptsByType)) {
    let score = 0
    if (calculationMethod.value === 'latestScore') {
      let latestTime = -Infinity
      let latestId = -Infinity
      for (const attempt of attempts) {
        const percent = validPercent(attempt)
        const time = Date.parse(attempt.date_finish.replace(' ', 'T'))
        if (percent === null || !Number.isFinite(time)) continue
        const id = Number(attempt.id)
        if (time > latestTime || (time === latestTime && id > latestId)) {
          latestTime = time
          latestId = id
          score = percent
        }
      }
    } else {
      for (const attempt of attempts) score = Math.max(score, validPercent(attempt) ?? 0)
    }
    cells[key] = { text: score === 0 ? '' : `${score}%`, count: attempts.length,
      className: [score === 0 ? '' : getSuccessTagType(score), attempts.length > 1 ? 'attempts-indicator' : ''].filter(Boolean).join(' ') }
  }
  return cells
}
const tableData = computed<TableRow[]>(() => studentsGroupData.value
  .filter(student => selectedStudentId.value === 0 || selectedStudentId.value === student.id)
  .map(student => {
    const attemptsByType = indexAttempts(student.studentAttempts)
    return { ...student, student_id: `student:${student.id}`, attemptsByType,
      cells: summarize(attemptsByType), hasChildren: student.studentAttempts.length > 0 }
  }))
// Даты и отдельные попытки создаются только при раскрытии строки.
const loadChildren = (row: TableRow, _treeNode: unknown, resolve: (rows: TableRow[]) => void) => {
  if (row.date) {
    resolve([{ student_id: `${row.student_id}:details`, studentAttempts: row.studentAttempts,
      attemptsByType: row.attemptsByType, cells: row.cells, attemptsLabels: true }])
    return
  }
  const byDate: Record<string, Attempt[]> = {}
  for (const attempt of row.studentAttempts) {
    const date = attempt.date_finish.slice(0, 10)
    ;(byDate[date] ??= []).push(attempt)
  }
  resolve(Object.entries(byDate).sort(([a], [b]) => b.localeCompare(a)).map(([date, attempts]) => {
    const attemptsByType = indexAttempts(attempts)
    return { student_id: `${row.student_id}:date:${date}`, date, studentAttempts: attempts,
      attemptsByType, cells: summarize(attemptsByType), hasChildren: true }
  }))
}
// Сбрасываем кеш раскрытых строк только при смене набора данных, не при переключении столбцов.
const tableRevision = ref(0)
watch([tableData, calculationMethod], () => { tableRevision.value++ }, { flush: 'pre' })

const loadData = async () => {
  const id = groupId.value
  if (!id || studentsGroupsData[id]) return
  studentsGroupsData[id] = { list: [], date: new Date(), loading: true }
  try {
    const response = await axios.get('/analytic/student-group-summary', { params: { group_id: id } })
    // Явная проекция: вложенные вопросы не сохраняются и не попадают в реактивность.
    const list: StudentSummary[] = (response.data as StudentSummary[]).map(student => ({
      id: student.id, f: student.f, i: student.i,
      studentAttempts: (student.studentAttempts || []).map(a => ({
        id: a.id, date_finish: a.date_finish, success_percent: a.success_percent,
        attempt_type: a.attempt_type, attempt_type_id: a.attempt_type_id
      }))
    }))
    studentsGroupsData[id] = { list, date: new Date(), loading: false }
  } catch (err) {
    delete studentsGroupsData[id]
    console.log(err)
    ElMessage({ message: 'Ошибка загрузки данных', type: 'error' } as MessageParams)
  }
}

const getSuccessTagType = (success: number | string): 'info' | 'success' | 'warning' | 'danger' => {
  const normalized = String(success).trim()
  if (normalized === '-' || normalized === '') {
    return 'info'
  }
  const percent = parseFloat(normalized)
  if (isNaN(percent)) {
    return 'info'
  }
  if (percent >= 90) return 'success'
  if (percent >= 75) return 'warning'
  return 'danger'
}

const validPercent = (attempt: Attempt): number | null => {
  const raw = attempt.success_percent
  if (raw == null || String(raw).trim() === '') return null
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null
}
const getCellClassName = ({ row, column }: { row: TableRow; column: { columnKey?: string } }): string => {
  const key = column.columnKey
  if (!key) return ''
  const test = columnByKey.value.get(key)
  if (!test) return ''
  if (test.disabled) return 'no-data-cell'
  if (row.attemptsLabels) return 'attempts-labels'
  return (row.cells[key] || EMPTY_CELL).className
}

const studentsList = computed(() => [
  { label: 'Все студенты', value: 0 },
  ...studentsGroupData.value.map(s => ({
    label: `${s.f} ${s.i}`.trim(),
    value: s.id
  }))
])

// При переключении группы восстанавливаем её фильтры до записи новых настроек.
let restoringGroup = false
const groupSettingsKey = (id: number) => `${settingsKey}.group.${id}`
const saveGeneralSettings = () => writeSettings(settingsKey, {
  groupId: groupId.value,
  dates: dates.value,
  calculationMethod: calculationMethod.value,
  showHiddenSubjects: showHiddenSubjects.value
})
const saveGroupSettings = () => {
  if (restoringGroup || groupId.value === null) return
  writeSettings(groupSettingsKey(groupId.value), {
    selectedStudentId: selectedStudentId.value,
    hiddenColumnGroups: hiddenColumnGroups.value
  })
}
watch([dates, calculationMethod, showHiddenSubjects], saveGeneralSettings, { deep: true, flush: 'sync' })
watch([selectedStudentId, hiddenColumnGroups], saveGroupSettings, { deep: true, flush: 'sync' })
watch(groupId, (newId, oldId) => {
  if (newId === oldId) return
  restoringGroup = true
  try {
    const groupSettings = newId === null ? {} : readSettings(groupSettingsKey(newId))
    selectedStudentId.value = positiveId(groupSettings.selectedStudentId) ?? 0
    hiddenColumnGroups.value = Array.isArray(groupSettings.hiddenColumnGroups)
      ? groupSettings.hiddenColumnGroups.filter((key): key is string => typeof key === 'string') : []
  } finally { restoringGroup = false }
  saveGeneralSettings()
  if (newId !== null) void loadData()
}, { flush: 'sync' })

// Сбрасываем устаревший фильтр студента только после загрузки группы, не при пустом периоде.
watch(() => groupId.value === null ? undefined : studentsGroupsData[groupId.value], data => {
  if (data && !data.loading && selectedStudentId.value !== 0 &&
      !data.list.some(student => student.id === selectedStudentId.value)) {
    selectedStudentId.value = 0
  }
})

const handleGroupChange = (selectedId: number) => {
  if (!positiveId(selectedId)) return
  const newPath = `/analytic/group/${selectedId}`
  if (route.path !== newPath) void router.replace(newPath)
}

const datesShortcuts = [
  {
    text: 'Сегодня',
    value: () => {
      const start = new Date()
      const end = new Date()
      return [start, end]
    },
  },
  {
    text: 'За неделю',
    value: () => {
      const start = new Date()
      const end = new Date()
      start.setTime(start.getTime() - 3600 * 1000 * 24 * 7)
      return [start, end]
    },
  },
  {
    text: 'За месяц',
    value: () => {
      const start = new Date()
      const end = new Date()
      start.setTime(start.getTime() - 3600 * 1000 * 24 * 30)
      return [start, end]
    },
  },
  {
    text: 'За всё время',
    value: () => ["2026-01-01", "2030-01-01"],
  },
]


const restoreRouteGroup = () => {
  const explicitId = positiveId(route.params.id)
  const id = explicitId ?? positiveId(readSettings(settingsKey).groupId)
  groupId.value = id
  if (id !== null && explicitId === null) handleGroupChange(id)
}
onMounted(() => { restoreRouteGroup(); void competenceSetsStore.load(); void subjectGroupsStore.load() })
watch(() => route.params.id, restoreRouteGroup)
</script>

<template>
  <div class="student-summary">
    <h2 class="analytic-toolbar">
      Студент
      <el-select v-model="selectedStudentId" style="width: 250px;">
        <el-option v-for="student in studentsList" :key="student.value" :label="student.label" :value="student.value" />
      </el-select>
      Сводная таблица
      <el-select v-model="calculationMethod" style="width: 230px">
        <el-option label="лучший результат" value="bestScore" />
        <el-option label="самый новый результат" value="latestScore" />
      </el-select>
      студентов группы
      <el-select v-model="groupId" placeholder="Выберите группу" style="width: 200px" @change="handleGroupChange">
        <!-- <el-option v-for="group in groupedAndSortedGroups" :key="group.academicGroup_id" :label="`${group.name} (${group.educationMode}, ${group.academicGroup_year})`" :value="group.academicGroup_id" /> -->
        <el-option-group v-for="modeGroup in groupedAndSortedGroups" :key="modeGroup.educationMode" :label="modeGroup.educationMode">
          <el-option v-for="group in modeGroup.groups" :key="group.academicGroup_id" :label="`${group.name} (${group.academicGroup_year}, №${group.academicGroup_id})`" :value="group.academicGroup_id" />
        </el-option-group>
      </el-select>
      за период
      <el-date-picker v-model="dates" type="daterange" unlink-panels start-placeholder="дата начала" end-placeholder="дата окончания" :shortcuts="datesShortcuts" format="YYYY-MM-DD" value-format="YYYY-MM-DD" />
      включительно
    </h2>
    <div class="column-filters" aria-label="Видимые столбцы таблицы">
      <div class="column-filter-row">
        <span class="column-filter-label">Показывать:</span>
        <el-checkbox v-model="showHiddenSubjects" border size="small">Показать скрытые предметы</el-checkbox>
        <el-checkbox v-for="filter in columnFilters.slice(0, 4)" :key="filter.key"
          border size="small" :model-value="isFilterChecked(filter.keys)"
          @change="setFilter(filter.keys, $event === true)">{{ filter.name }}</el-checkbox>
        <el-button size="small" @click="showAllColumns">Все</el-button>
        <el-button size="small" @click="hideAllColumns">Ничего</el-button>
      </div>
      <div v-if="columnFilters.length > 4" class="column-filter-row">
        <span class="column-filter-label">Преподаватели:</span>
        <el-checkbox v-for="filter in columnFilters.slice(4)" :key="filter.key"
          border size="small" :model-value="isFilterChecked(filter.keys)"
          @change="setFilter(filter.keys, $event === true)">{{ filter.name }}</el-checkbox>
      </div>
    </div>
    <div v-if="unmappedCount" class="analytic-warning">Попыток без корректного типа или ID: {{ unmappedCount }}. Они учтены в общем количестве, но не распределены по тестам.</div>
    <el-table  :key="`${tableRevision}:${columnLayoutKey}`" :data="tableData" lazy :load="loadChildren" :tree-props="{ hasChildren: 'hasChildren' }" border :row-key="(row) => String(row.student_id)" :cell-class-name="getCellClassName" max-height="calc(100vh - 210px)">
      <el-table-column fixed label="Студент" align="center">
        <el-table-column prop="id" label="№" width="100" align="center"></el-table-column>
        <el-table-column prop="f" label="Фамилия" width="125"></el-table-column>
        <el-table-column prop="i" label="Имя" width="125"></el-table-column>
      </el-table-column>

      <el-table-column v-for="group in columnGroups" :key="group.key" :label="group.name" align="left">
        <el-table-column v-for="test in group.columns" :key="test.key" :label="test.name" :column-key="test.key"
          align="center" :width="group.key === 'competenceSets' ? 50 : ['general', 'semesters', 'competenceGroups'].includes(group.key) ? 42 : 60" class-name="result-column" label-class-name="result-column" show-overflow-tooltip>
          <template #header>
            <span v-if="group.key === 'competenceSets'" class="competence-set-header" :title="test.title || test.name">
              <span v-for="(line, index) in competenceSetHeader(test.name)" :key="index">{{ line }}</span>
            </span>
            <span v-else :title="test.title || (test.disabled ? 'Пока недоступно' : test.name)">{{ test.name }}</span>
          </template>
          <template #default="scope">
            <span v-if="test.disabled">—</span>
            <div v-else-if="scope.row.attemptsLabels">
              <el-tag v-for="attempt in (scope.row.attemptsByType[test.key] || [])" :key="attempt.id"
                :type="getSuccessTagType(validPercent(attempt) ?? '-')" :title="String(attempt.id)">
                {{ validPercent(attempt) === null ? '—' : `${validPercent(attempt)}%` }}
              </el-tag>
            </div>
            <div v-else :data-attempts="(scope.row.cells[test.key] || EMPTY_CELL).count">
              {{ (scope.row.cells[test.key] || EMPTY_CELL).text }}
            </div>
          </template>
        </el-table-column>
      </el-table-column>

      <el-table-column label="Попытки" width="120">
        <template #default="scope">
          {{ scope.row.studentAttempts.length }} {{ scope.row.date }}
        </template>
      </el-table-column>

    </el-table>
  </div>

</template>

<style lang="scss">
.student-summary .analytic-toolbar {
  font-size: 15px;
  font-weight: 400;
  line-height: 1.4;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 8px;
  margin: 0 0 8px;
}
.student-summary .el-table .el-table__cell {
  padding-top: 4px;
  padding-bottom: 4px;
}
.student-summary .el-table .result-column .cell {
  padding-left: 2px;
  padding-right: 2px;
  line-height: 20px;
  font-size: 13px;
}
.student-summary th .competence-set-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 14px;
  font-size: 11px;
  white-space: normal;
  overflow-wrap: anywhere;
}
.student-summary .competence-set-header > span {
  max-width: 100%;
}
.student-summary td.result-column.attempts-indicator .cell {
  padding-right: 10px;
}
.student-summary td.result-column.attempts-indicator .cell div::after {
  font-size: 8px;
}

.column-filters {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin: 0 0 8px;
  padding: 6px 8px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
}
.column-filter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 6px;
}
.column-filter-label { font-size: 13px; font-weight: 600; }
.column-filters .el-checkbox, .column-filters .el-button { margin: 0; }
.column-filters .el-checkbox.is-bordered.is-checked { background: var(--el-color-primary-light-9); }

/* Исправляем только панель фильтров в тёмной теме, не меняя цвета таблицы. */
@media (prefers-color-scheme: dark) {
  .student-summary .column-filters {
    background: var(--color-background-soft, #222);
    border-color: var(--color-border-hover, #555);
    color: var(--color-heading, #fff);
  }
  .student-summary .column-filter-label { color: #eee; }
  .student-summary .column-filters .el-checkbox.is-bordered {
    background: #282828;
    border-color: #666;
  }
  .student-summary .column-filters .el-checkbox .el-checkbox__label { color: #eee; }
  .student-summary .column-filters .el-checkbox.is-bordered.is-checked {
    background: #24384b;
    border-color: #409eff;
  }
  .student-summary .column-filters .el-checkbox.is-checked .el-checkbox__label { color: #d3eaff; }
  .student-summary .column-filters .el-button {
    background: #282828;
    color: #eee;
    border-color: #666;
  }
}

.analytic-warning { color: var(--el-color-warning); margin-bottom: 6px; }

.student-summary {
  padding: 20px;
  grid-column: 1 / -1;
}

td.success {
  background-color: var(--el-color-success-light-9) !important;
  color: var(--el-color-success) !important;
}

/* Жёлтый — предупреждение (75–89 %) */
td.warning {
  background-color: var(--el-color-warning-light-9) !important;
  color: var(--el-color-warning) !important;
}

/* Красный — неудовлетворительно (< 75 %) */
td.danger {
  background-color: var(--el-color-danger-light-9) !important;
  color: var(--el-color-danger) !important;
}

.student-summary .result-column .cell {
  padding-left: 4px;
  padding-right: 4px;
}

.student-summary td.result-column.attempts-labels .cell .el-tag {
  margin: 3px 1px;
  padding: 0 3px;
}

.student-summary th .cell {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Отсутствующие данные */
td.no-data-cell {
  // background-color: #FBFBFB !important;
  color: #6b7280 !important;
  font-style: italic;
}

td.attempts-labels {
  // background-color: #FBFBFB !important;
  padding: 0px !important;
  vertical-align: top;

  .cell {
    padding: 0px;

    .el-tag {
      display: block;
      margin: 5px;
      line-height: 1.5em;
      height: 1.5em;
    }
  }
}




.attempts-indicator {
  position: relative;
  padding-right: 28px;
}

.attempts-indicator .cell div::after {
  content: attr(data-attempts);
  display: block;
  position: absolute;
  top: 0px;
  right: 0px;
  background: #BBB;
  color: white;
  font-size: 10px;
  padding: 1px 0px;
  box-sizing: content-box;
  // border-radius: 8px;
  width: 1.3em;
  height: 1.3em;
  line-height: 1.3em;
  text-align: center;
}
</style>