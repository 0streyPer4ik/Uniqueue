<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import QuestionErrorSummary from '@/components/QuestionErrorSummary.vue'
import { GroupsStore, SubjectsStore, QuestionStore, CompetencesStore, CompetenceSetsStore, SubjectGroupsStore, ProfileStore } from '@/stores'
import { CompetenceGroup, competenceGroupIds, competenceGroupName } from '@/interfaces/AttemptType'
import type { QuestionInterface, SubjectInterface } from '@/interfaces/QuestionInterface'

const router = useRouter()
const groups = GroupsStore(), subjects = SubjectsStore(), questions = QuestionStore()
const catalog = CompetencesStore(), sets = CompetenceSetsStore(), profile = ProfileStore()
const subjectGroups = SubjectGroupsStore()
// Separate preferences by account; do not overwrite saved group before the catalog arrives.
const storageKey = `akit.competenceMatrix.v1.${profile.getUser?.role}.${profile.getUser?.id}`
type MatrixPreferences = { level?: string; tab?: string; groups?: Record<string, string>; showHidden?: boolean; statsTab?: string }
let saved: MatrixPreferences = {}
try { saved = JSON.parse(localStorage.getItem(storageKey) || '{}') || {} } catch { /* defaults */ }
const showHidden = ref(saved.showHidden !== false)
const statsTab = ref(saved.statsTab === 'errors' ? 'errors' : 'coverage')
const levelTab = ref(saved.level === '2' ? '2' : '1')
const groupSelections = ref<Record<string, string>>({
  '1': typeof saved.groups?.['1'] === 'string' ? saved.groups['1'] : '',
  '2': typeof saved.groups?.['2'] === 'string' ? saved.groups['2'] : '',
})
const groupId = computed({
  get: () => groupSelections.value[levelTab.value] || '',
  set: (value: string) => { groupSelections.value[levelTab.value] = value },
})
const allowedTabs = computed(() => profile.hasRoleAdmin ? ['stats', 'matrix', 'problems'] : ['stats', 'matrix'])
const tab = ref(typeof saved.tab === 'string' && allowedTabs.value.includes(saved.tab) ? saved.tab : 'stats')
watch([levelTab, tab, groupSelections, showHidden, statsTab], () => {
  try { localStorage.setItem(storageKey, JSON.stringify({ level: levelTab.value, tab: tab.value, groups: groupSelections.value, showHidden: showHidden.value, statsTab: statsTab.value })) } catch { /* storage unavailable */ }
}, { deep: true })
watch(allowedTabs, list => { if (!list.includes(tab.value)) tab.value = 'stats' })
const level = computed(() => Number(levelTab.value))
// Semester determines question eligibility, not whether a group is shown.
const levelGroups = computed(() => groups.list.filter(g => Number(g.education_level) === level.value)
  .slice().sort((a,b) => a.name.localeCompare(b.name,'ru',{numeric:true}) || Number(a.academicGroup_id)-Number(b.academicGroup_id)))
const groupMode = (mode: string) => {
  const value = String(mode || '').trim().toLowerCase()
  if (value === 'очная') return 'Очная форма'
  if (value === 'заочная') return 'Заочная форма'
  return value ? String(mode) : 'Форма не указана'
}
const groupedLevelGroups = computed(() => {
  const sections = new Map<string, typeof levelGroups.value>()
  for (const g of levelGroups.value) {
    const mode = groupMode(g.educationMode)
    if (!sections.has(mode)) sections.set(mode, [])
    sections.get(mode)!.push(g)
  }
  const rank = (mode: string) => mode === 'Очная форма' ? 0 : mode === 'Заочная форма' ? 1 : 2
  return [...sections].map(([mode, items]) => ({ mode, items })).sort((a,b) => rank(a.mode)-rank(b.mode))
})
const unclassifiedGroupCount = computed(() => groups.list.filter(g => ![1,2].includes(Number(g.education_level))).length)
watch([levelGroups, levelTab], ([list]) => {
  if (!list.length) return
  if (!list.some(g => String(g.academicGroup_id) === groupId.value)) groupId.value = list[0] ? String(list[0].academicGroup_id) : ''
}, { immediate: true })
const group = computed(() => levelGroups.value.find(g => String(g.academicGroup_id) === groupId.value))
const current = computed(() => Number(group.value?.semestr))
const validSemester = computed(() => Number.isInteger(current.value) && current.value >= 1)
const maxSemester = computed(() => level.value === 2 ? 4 : 8)
const competencies = computed(() => catalog.getByLevel(level.value))
const byId = computed(() => new Map(catalog.list.map(c => [Number(c.competence_id), c])))
const levelSubjects = computed(() => subjects.list.filter(s => Number(s.education_level) === level.value).slice().sort((a,b) => Number(a.semestr)-Number(b.semestr) || a.name_subject.localeCompare(b.name_subject,'ru')))
const eligible = (s: SubjectInterface) => validSemester.value && Number.isInteger(Number(s.semestr)) && Number(s.semestr) >= 1 && Number(s.semestr) < current.value && Number(s.semestr) <= maxSemester.value
const visibleSubjects = computed(() => levelSubjects.value.filter(s => showHidden.value || Number(s.enabled) === 1))
const questionsBySubject = computed(() => {
  const map = new Map<number, QuestionInterface[]>()
  for (const q of questions.list) { const id = Number(q.id_subject); const list = map.get(id) || []; list.push(q); map.set(id,list) }
  return map
})
const qList = (s: SubjectInterface) => questionsBySubject.value.get(Number(s.id)) || []
const ids = (q: QuestionInterface) => new Set((q.competences || []).map(c => Number(c.competence_id)))
const subjectGroupMembership = computed(() => {
  const map = new Map<number, typeof subjectGroups.list>()
  for (const g of subjectGroups.list) {
    if (Number(g.subject_group_level) !== level.value) continue
    for (const id of new Set(g.subject_ids.map(Number))) {
      const members = map.get(id) || []
      members.push(g)
      map.set(id, members)
    }
  }
  return map
})
const matrix = computed(() => visibleSubjects.value.map(s => {
  const counts: Record<number,number> = {}; const list = qList(s)
  for (const q of list) for (const id of ids(q)) counts[id] = (counts[id] || 0) + 1
  return { id:s.id, hidden:Number(s.enabled) !== 1, name:s.name_subject, groupNames:(subjectGroupMembership.value.get(Number(s.id)) || []).map(g=>g.subject_group_name+(Number(g.enabled)===1?'':' (откл.)')).join(', '), sem:s.semestr, total:list.length, missing:list.filter(q => !ids(q).size).length, counts }
}))
// Explicit width prevents Element Plus from distributing surplus table space to this column.
const groupColumnWidth = computed(() => Math.min(220, Math.max(150,
  ...matrix.value.map(row => Math.ceil(row.groupNames.length * 7.5) + 24)
)))
const total = computed(() => {
  const counts: Record<number,number> = {}
  for (const row of matrix.value) for (const c of competencies.value) counts[c.competence_id] = (counts[c.competence_id] || 0) + (row.counts[c.competence_id] || 0)
  return { id:-1, hidden:false, name:'Итого', groupNames:'', sem:'', total:matrix.value.reduce((n,r)=>n+r.total,0), missing:matrix.value.reduce((n,r)=>n+r.missing,0), counts }
})
function memberRowClassName({ row }: { row: { hidden: boolean } }): string {
  return row.hidden ? 'hidden-subject-row' : ''
}
function matrixRowClassName({ row }: { row: { id: number; hidden: boolean } }): string {
  return row.id === -1 ? 'total-row' : row.hidden ? 'hidden-subject-row' : ''
}
type StatDef = {key:string; name:string; subject:(s:SubjectInterface)=>boolean; question:(q:QuestionInterface)=>boolean}
const stats = computed(() => {
  const all = () => true
  const compFilter = (members:number[]) => {const set = new Set(members); return (q:QuestionInterface) => [...ids(q)].some(id=>set.has(id))}
  const sections:{name:string; defs:StatDef[]}[] = [
    {name:'Компетенции',defs:competencies.value.map(c=>({key:`competence:${c.competence_id}`,name:c.competence_name,subject:all,question:compFilter([c.competence_id])}))},
    {name:'Группы компетенций',defs:competenceGroupIds().filter(id=>id!==CompetenceGroup.ОК).map(id=>({key:`competenceGroup:${id}`,name:CompetenceGroup[id],subject:all,question:compFilter(competencies.value.filter(c=>competenceGroupName(c.competence_name)===CompetenceGroup[id]).map(c=>c.competence_id))}))},
    {name:'Наборы компетенций',defs:sets.list.filter(s=>s.competence_set_level===level.value).map(s=>({key:`competenceSet:${s.competence_set_id}`,name:`${s.competence_set_name} (${s.competence_ids.map(id=>byId.value.get(id)?.competence_name || `ID ${id}`).join(', ') || 'пустой набор'})`+(s.enabled===1?'':' (отключён)'),subject:all,question:compFilter(s.competence_ids.filter(id=>Number(byId.value.get(id)?.competence_level)===level.value))}))},
    {name:'Семестры',defs:Array.from({length:maxSemester.value},(_,i)=>({key:`semester:${i+1}`,name:`Семестр ${i+1}`,subject:s=>Number(s.semestr)===i+1,question:all}))},
    {name:'Курсы',defs:Array.from({length:maxSemester.value/2},(_,i)=>({key:`course:${i+1}`,name:`Курс ${i+1}`,subject:s=>Math.ceil(Number(s.semestr)/2)===i+1 && 2*(i+1)<current.value,question:all}))},
    {name:'Группы предметов',defs:subjectGroups.list.filter(g=>g.subject_group_level===level.value).map(g=>({key:`subjectGroup:${g.subject_group_id}`,name:g.subject_group_name+(g.enabled===1?'':' (отключена)'),subject:s=>g.subject_ids.includes(Number(s.id)),question:all}))},
  ]
  return sections.map(section=>({name:section.name, rows:section.defs.map(d=>{
    let subjectCount=0, questionCount=0, excludedSubjects=0, excludedQuestions=0
    for (const s of levelSubjects.value.filter(s=>eligible(s)&&d.subject(s))) { const count=qList(s).filter(d.question).length; if (Number(s.enabled) === 1) { if(count) subjectCount++; questionCount+=count } else { if(count) excludedSubjects++; excludedQuestions+=count } }
    const members = d.key.startsWith('subjectGroup:') ? levelSubjects.value.filter(d.subject).map(s=>({
      id:s.id, name:s.name_subject, semester:s.semestr, questions:qList(s).length,
      hidden:Number(s.enabled)!==1,
    })) : []
    return {key:d.key,name:d.name,subjectCount,questionCount,excludedSubjects,excludedQuestions,members}
  }).filter(row => !(row.key.startsWith('semester:') || row.key.startsWith('course:')) || row.questionCount + row.excludedQuestions > 0)}))
})
const problems = computed(() => levelSubjects.value.map(s=>{
  const list=qList(s), rows:{id:number|null; problem:string; description:string}[]=[]
  const active = Number(s.enabled) === 1
  if (subjectGroups.loaded && !subjectGroups.failed) {
    const memberships = subjectGroupMembership.value.get(Number(s.id)) || []
    const activeMemberships = memberships.filter(g => Number(g.enabled) === 1)
    if (active && !activeMemberships.length) rows.push({id:null,problem:'Предмет не входит ни в одну активную группу предметов',description:memberships.map(g => `${g.subject_group_name} (отключена)`).join(', ')})
    if (memberships.length > 1) rows.push({id:null,problem:`Предмет входит в несколько групп предметов (${memberships.length})`,description:memberships.map(g => g.subject_group_name + (Number(g.enabled) === 1 ? '' : ' (отключена)')).join(', ')})
  }
  if (!active) return {id:s.id,name:s.name_subject,rows}
  const used=new Set<number>(), linked=new Set((s.competences||[]).map(c=>Number(c.competence_id)))
  if (!list.length) rows.push({id:null,problem:'Нет вопросов',description:''})
  for(const q of list){
    const issues:string[]=[], members=ids(q)
    if(!members.size) issues.push('Без компетенций')
    for(const id of members){used.add(id); const c=byId.value.get(id); if(catalog.loaded){if(!c) issues.push(`Неизвестная компетенция ID ${id}`); else if(Number(c.competence_level)!==level.value) issues.push(`${c.competence_name}: другой уровень`)} }
    if(![1,2,3,4,5].includes(Number(q.id_question_type))) issues.push('Неизвестный тип вопроса')
    if(Array.isArray(s.competences) && [...members].some(id=>!linked.has(id))) issues.push('Нет связи компетенции с предметом')
    if(issues.length) rows.push({id:q.id,problem:issues.join('; '),description:q.content?.description || q.content?.qDescription?.join(' ') || ''})
  }
  if(Array.isArray(s.competences)) for(const id of linked) if(!used.has(id)) rows.push({id:null,problem:`Лишняя связь предмета: ${byId.value.get(id)?.competence_name || id}`,description:''})
  return {id:s.id,name:s.name_subject,rows}
}).filter(s=>s.rows.length))
const problemCount=computed(()=>problems.value.reduce((n,s)=>n+s.rows.length,0))
function edit(row:{id:number|null}) {if(row.id!==null && profile.hasRoleAdmin) window.open(router.resolve({name:'edit',params:{id:row.id}}).href,'_blank','noopener,noreferrer')}
onMounted(()=>{if(profile.canViewCompetenceMatrix){void catalog.load();void sets.load();void subjectGroups.load()}})
watch(()=>profile.canViewCompetenceMatrix, allowed=>{if(!allowed) void router.replace({name:'home'})})
</script>

<template>
  <main v-if="profile.canViewCompetenceMatrix" class="competence-page" :class="{ 'matrix-mode': tab === 'matrix' }">
    <el-alert v-if="catalog.failed || sets.failed || subjectGroups.failed" type="error" :closable="false" title="Не удалось загрузить справочник компетенций или наборов" show-icon><el-button size="small" @click="catalog.load(); sets.load(); subjectGroups.load()">Повторить</el-button></el-alert>
    <div class="filter-bar">
      <el-tabs v-model="levelTab" class="level-tabs" aria-label="Уровень подготовки">
        <el-tab-pane label="Бакалавры" name="1" />
        <el-tab-pane label="Магистры" name="2" />
      </el-tabs>
      <span class="filter-chevron" aria-hidden="true">›</span>
      <el-tabs v-model="tab" class="section-tabs" aria-label="Раздел">
        <el-tab-pane label="Статистика" name="stats" />
        <el-tab-pane label="Матрица компетенций" name="matrix" />
        <el-tab-pane v-if="profile.hasRoleAdmin" :label="`Проблемы (${problemCount})`" name="problems" />
      </el-tabs>
      <el-tooltip v-if="tab!=='stats'" :content="`Все семестры · ${visibleSubjects.length} дисциплин`" placement="bottom">
        <span class="scope-label">Дисциплин: {{ visibleSubjects.length }}</span>
      </el-tooltip>
    </div>
    <template v-if="tab==='stats'">
      <p v-if="unclassifiedGroupCount" class="hint">Групп без корректного уровня подготовки: {{ unclassifiedGroupCount }}. Проверьте справочник академических групп.</p>
      <el-empty v-if="!levelGroups.length" description="Нет групп этого уровня или справочник ещё загружается" />
      <template v-else>
        <div class="group-bar" aria-label="Академические группы">
          <div v-for="section in groupedLevelGroups" :key="section.mode" class="group-section" role="group" :aria-label="section.mode">
            <span class="group-mode-label">{{ section.mode }}</span>
            <el-button-group class="group-buttons">
              <el-button v-for="g in section.items" :key="g.academicGroup_id" size="small"
                :class="{ 'selected-group': groupId === String(g.academicGroup_id) }"
                :aria-pressed="groupId === String(g.academicGroup_id)"
                @click="groupId = String(g.academicGroup_id)">{{ g.name }}</el-button>
            </el-button-group>
          </div>
        </div>
        <div v-if="group" class="group-info">
          <strong>{{ group.name }}</strong>
          <span>{{ level === 1 ? 'Бакалавриат' : 'Магистратура' }}</span>
          <span>{{ groupMode(group.educationMode) }}</span>
          <span>Год набора: {{ Number(group.academicGroup_year) > 0 ? group.academicGroup_year : 'не указан' }}</span>
          <span v-if="validSemester">Курс: {{ Math.ceil(current / 2) }}</span>
          <span :class="{ missing: !validSemester }">Текущий семестр: {{ validSemester ? current : 'не указан' }}</span>
        </div>
        <div v-if="group" class="group-stat-switch">
          <el-radio-group v-model="statsTab" size="small">
            <el-radio-button value="coverage">Обеспеченность вопросами</el-radio-button>
            <el-radio-button value="errors">Статистика ошибок</el-radio-button>
          </el-radio-group>
        </div>
        <QuestionErrorSummary v-if="group && statsTab === 'errors'" :group-id="Number(group.academicGroup_id)" />
        <div v-else v-loading="catalog.loading || (!sets.loaded && !sets.failed) || (!subjectGroups.loaded && !subjectGroups.failed)" class="stats-grid">
          <div v-for="column in [[stats[0]], [stats[1], stats[2], stats[5]], [stats[3], stats[4]]]" :key="column[0].name" class="stats-column">
            <section v-for="section in column.filter(s => s.rows.length > 0)" :key="section.name">
              <h3>{{ section.name }}</h3>
              <el-table :key="`${level}:${groupId}:${section.name}`" :data="section.rows" border size="small" row-key="key">
                <el-table-column v-if="section.name === 'Группы предметов'" type="expand" width="30">
                  <template #default="{row}">
                    <div class="subject-group-members">
                      <el-table v-if="row.members.length" :data="row.members" size="small" row-key="id" border :row-class-name="memberRowClassName">
                        <el-table-column prop="name" label="Предмет" min-width="120" show-overflow-tooltip />
                        <el-table-column prop="semester" label="Сем." width="46" align="center" />
                        <el-table-column prop="questions" label="Вопр." width="48" align="center" />
                      </el-table>
                      <span v-else class="hint">Нет предметов</span>
                    </div>
                  </template>
                </el-table-column>
                <el-table-column prop="name" label="Наименование" min-width="125" />
                <el-table-column label="Активные" align="center"><el-table-column prop="subjectCount" label="Предм." width="62" align="center" /><el-table-column prop="questionCount" label="Вопр." width="62" align="center" /></el-table-column>
                <el-table-column label="Исключённые" align="center"><el-table-column prop="excludedSubjects" label="Предм." width="62" align="center" /><el-table-column prop="excludedQuestions" label="Вопр." width="62" align="center" /></el-table-column>
              </el-table>
            </section>
          </div>
        </div>
      </template>
    </template>
    <template v-else>
        <p v-if="!questions.list.length" class="hint">Банк вопросов пуст или ещё загружается. Дождитесь загрузки перед оценкой проблем.</p>
        <template v-if="tab==='matrix'">
          <div class="matrix-visibility"><el-checkbox v-model="showHidden">Показать скрытые предметы</el-checkbox></div>
          <div class="matrix-table-area">
          <el-table :data="[...matrix,total]" border size="small" row-key="id" height="100%" v-loading="catalog.loading" :row-class-name="matrixRowClassName">
            <el-table-column label="Скрыт" fixed width="54" align="center"><template #default="{row}"><template v-if="row.id !== -1"><span>{{ row.hidden ? 'Да' : '' }}</span></template></template></el-table-column><el-table-column prop="name" label="Предмет" fixed min-width="180" show-overflow-tooltip/><el-table-column prop="groupNames" label="Группа" :width="groupColumnWidth" show-overflow-tooltip/><el-table-column prop="sem" label="Сем." width="42" align="center"/><el-table-column prop="total" label="Всего" width="48" align="center"/>
            <el-table-column v-for="c in competencies" :key="c.competence_id" :label="c.competence_name" width="58" align="center"><template #default="{row}"><span :class="{'positive':row.counts[c.competence_id]>0}">{{row.counts[c.competence_id] || ''}}</span></template></el-table-column>
          </el-table>
          </div>
        </template>
        <template v-else-if="profile.hasRoleAdmin">
          <el-empty v-if="!problems.length" description="Проблем не обнаружено в загруженных данных"/>
          <el-collapse v-else><el-collapse-item v-for="s in problems" :key="s.id" :name="s.id" :title="`${s.name} (${s.rows.length})`"><el-table :data="s.rows" size="small" border @row-dblclick="edit"><el-table-column prop="id" label="ID" width="85"/><el-table-column prop="problem" label="Проблема" min-width="220"/><el-table-column prop="description" label="Вопрос / подробности" min-width="260" show-overflow-tooltip/><el-table-column label="Редактор" width="100"><template #default="{row}"><el-button v-if="row.id!==null" link type="primary" @click="edit(row)">Открыть</el-button></template></el-table-column></el-table></el-collapse-item></el-collapse>
          <p class="hint">Двойной щелчок по строке вопроса открывает редактор.</p>
        </template>
    </template>
  </main>
</template>
<style scoped>
.competence-page {
  width: 100%; min-width: 0; max-width: 100%; padding: 4px 0;
  color: var(--color-text);
  --el-bg-color: var(--color-background);
  --el-bg-color-page: var(--color-background);
  --el-bg-color-overlay: var(--color-background-soft);
  --el-fill-color-blank: var(--color-background);
  --el-fill-color-light: var(--color-background-mute);
  --el-fill-color-lighter: var(--color-background-soft);
  --el-text-color-primary: var(--color-heading, var(--color-text));
  --el-text-color-regular: var(--color-text);
  --el-text-color-secondary: var(--color-text);
  --el-text-color-placeholder: var(--color-text);
  --el-border-color: var(--color-border-hover);
  --el-border-color-light: var(--color-border);
  --el-border-color-lighter: var(--color-border);
  --el-mask-color: rgba(128,128,128,.15);
}
@media (prefers-color-scheme: dark) {
  .competence-page {
    --el-color-primary: #79bbff;
    --el-color-danger: #f89898;
    --el-color-danger-light-9: #382323;
    --el-color-danger-light-8: #482b2b;
    --el-text-color-primary: #e5e5e5;
    --el-text-color-regular: #c8c8c8;
    --el-text-color-secondary: #aaa;
  }
}
.filter-bar { display: flex; align-items: center; flex-wrap: wrap; gap: 0 16px; border-bottom: 1px solid var(--color-border-hover); margin-bottom: 8px; min-width: 0; }
.filter-bar .level-tabs { flex: 0 0 auto; max-width: 100%; }
.filter-bar .section-tabs { flex: 0 1 auto; min-width: 0; max-width: 100%; }
.competence-page .filter-bar :deep(.el-tabs__header), .competence-page .group-bar :deep(.el-tabs__header) { margin: 0; }
.filter-bar :deep(.el-tabs__item) { height: 34px; padding: 0 12px; }
.filter-bar :deep(.el-tabs__item:first-child) { padding-left: 0; }
.filter-bar :deep(.el-tabs__item:last-child) { padding-right: 0; }
.competence-page .filter-bar :deep(.el-tabs__nav-wrap::after) { display: none; }
.filter-bar :deep(.el-tabs__content), .group-bar :deep(.el-tabs__content) { display: none; }
.group-bar { display: flex; align-items: center; gap: 12px; margin-bottom: 6px; min-width: 0; }
.group-bar .group-tabs { flex: 0 1 auto; min-width: 0; max-width: 100%; }
.group-bar :deep(.el-tabs__item) { height: 32px; padding: 0 13px; }
.semester-label, .scope-label { flex: 0 0 auto; white-space: nowrap; font-size: 13px; color: var(--el-text-color-secondary); cursor: help; }
.scope-label { margin-left: auto; }
.semester-label.missing { color: var(--el-color-danger); }
@media (max-width: 680px) {
  .filter-bar { gap: 0 8px; }
  .filter-bar .section-tabs { flex-basis: 100%; }
  .filter-bar :deep(.el-tabs__item) { padding: 0 8px; font-size: 13px; }
  .group-bar { gap: 8px; }
  .semester-label { font-size: 12px; }
  .scope-label { margin: 0 0 5px; }
}
h3 { font-size: 16px; margin: 5px 0 6px; color: var(--el-text-color-primary); }
.hint { font-size: 13px; margin: 8px 0 12px; color: var(--el-text-color-secondary); }
.stats-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 20px; align-items: start; }
.stats-column, .stats-column section { min-width: 0; }
.stats-column { display: flex; flex-direction: column; gap: 12px; }
.competence-page :deep(.el-tabs__item) { color: var(--el-text-color-regular); }
.competence-page :deep(.el-tabs__item.is-active), .competence-page :deep(.el-tabs__item:hover) { color: var(--el-color-primary); }
.competence-page :deep(.el-tabs__nav-next), .competence-page :deep(.el-tabs__nav-prev) { color: var(--el-text-color-regular); }
.competence-page :deep(.el-tabs__nav-wrap::after) { background: var(--color-border-hover); }
.competence-page :deep(.el-tabs__header) { margin-bottom: 10px; }
.competence-page :deep(.el-tabs--card > .el-tabs__header), .competence-page :deep(.el-tabs--card > .el-tabs__header .el-tabs__nav), .competence-page :deep(.el-tabs--card > .el-tabs__header .el-tabs__item) { border-color: var(--color-border-hover); }
.competence-page :deep(.el-tabs--card > .el-tabs__header .el-tabs__item.is-active) { background: var(--color-background-mute); border-bottom-color: var(--color-background-mute); }
.competence-page :deep(.el-table) {
  --el-table-bg-color: var(--color-background);
  --el-table-tr-bg-color: var(--color-background);
  --el-table-header-bg-color: var(--color-background-mute);
  --el-table-header-text-color: var(--el-text-color-primary);
  --el-table-text-color: var(--el-text-color-regular);
  --el-table-border-color: var(--color-border-hover);
  --el-table-row-hover-bg-color: var(--color-background-soft);
  --el-table-current-row-bg-color: var(--color-background-mute);
  --el-table-fixed-box-shadow: 0 0 8px rgba(0,0,0,.18);
}
.competence-page :deep(.el-collapse) {
  --el-collapse-border-color: var(--color-border-hover);
  --el-collapse-header-bg-color: var(--color-background-soft);
  --el-collapse-header-text-color: var(--el-text-color-primary);
  --el-collapse-content-bg-color: var(--color-background);
  --el-collapse-content-text-color: var(--el-text-color-regular);
}
.competence-page :deep(.el-collapse-item__header) { padding: 0 10px; }
.missing { color: var(--el-color-danger); font-weight: 600; }
.positive { font-weight: 600; }
.competence-page :deep(.total-row) { font-weight: 700; --el-table-tr-bg-color: var(--color-background-mute); }
@media (max-width: 1240px) { .stats-grid { grid-template-columns: repeat(2,minmax(0,1fr)); } }
@media (max-width: 820px) { .stats-grid { grid-template-columns: minmax(0,1fr); } }
/* Уровень подготовки — родительский переключатель; разделы — вложенные вкладки. */
.filter-bar { gap: 0 12px; }
.filter-bar .level-tabs { background: var(--color-background-soft); border: 1px solid var(--color-border-hover); border-radius: 6px; padding: 2px; }
.competence-page .filter-bar .level-tabs :deep(.el-tabs__active-bar) { display: none; }
.competence-page .filter-bar .level-tabs :deep(.el-tabs__item) { height: 28px; padding: 0 12px; border-radius: 4px; font-weight: 500; }
.competence-page .filter-bar .level-tabs :deep(.el-tabs__item.is-active) { background: #337ecc; color: #fff; box-shadow: inset 0 0 0 1px #409eff; font-weight: 700; }
.filter-chevron { font-size: 23px; line-height: 1; color: var(--el-text-color-secondary); flex: 0 0 auto; user-select: none; }
.filter-bar .section-tabs :deep(.el-tabs__item) { font-weight: 400; }
.filter-bar .section-tabs :deep(.el-tabs__item.is-active) { font-weight: 600; }
@media (max-width: 680px) {
  .filter-chevron { display: none; }
  .filter-bar .section-tabs { padding-left: 12px; margin-top: 3px; border-left: 2px solid var(--color-border-hover); }
}

/* Only the matrix tab fills the available viewport; scrolling belongs to el-table. */
:global(#app:has(> .competence-page.matrix-mode)) {
  height: 100vh;
  height: 100dvh;
  min-height: 0;
  box-sizing: border-box;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
  overflow: hidden;
  padding-bottom: 8px;
}
.competence-page.matrix-mode {
  grid-row: 2;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding-bottom: 0;
}
.matrix-mode > :not(.matrix-table-area) { flex-shrink: 0; }
.matrix-table-area { flex: 1 1 0; min-height: 0; min-width: 0; width: 100%; overflow: hidden; }
.matrix-table-area :deep(.el-table) { width: 100%; height: 100%; }
.matrix-table-area :deep(.el-table .cell) { padding-left: 4px; padding-right: 4px; }
.matrix-table-area :deep(.el-table th.el-table__cell .cell) { font-size: 12px; white-space: nowrap; }

/* Separate study modes, retaining one compact selection row. */
.group-bar { flex-wrap: wrap; gap: 6px 18px; margin-bottom: 5px; }
.group-section { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; max-width: 100%; }
.group-section + .group-section { border-left: 1px solid var(--color-border-hover); padding-left: 14px; }
.group-mode-label { font-size: 12px; color: var(--el-text-color-secondary); white-space: nowrap; }
.group-buttons { display: inline-flex; flex-wrap: wrap; max-width: 100%; }
.group-buttons :deep(.el-button) { height: 30px; padding: 0 11px; background: var(--color-background); color: var(--el-text-color-regular); border-color: var(--color-border-hover); }
.group-buttons :deep(.el-button:hover), .group-buttons :deep(.el-button.selected-group) { color: var(--el-color-primary); background: var(--color-background-mute); }
.group-buttons :deep(.el-button.selected-group) { font-weight: 700; }
.group-info { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 0; margin: 3px 0 9px; font-size: 12px; color: var(--el-text-color-secondary); }
.group-info > * + *::before { content: '·'; display: inline-block; padding: 0 8px; color: var(--el-text-color-secondary); }
.group-info strong { color: var(--el-text-color-primary); }
@media (max-width: 680px) { .group-section + .group-section { border-left: 0; padding-left: 0; } }
.matrix-visibility { display:flex; align-items:center; margin-bottom:4px; }
/* Keep excluded subjects readable, but visually distinct in both themes. */
.competence-page :deep(.hidden-subject-row) {
  --el-table-tr-bg-color: var(--color-background-mute);
  --el-table-row-hover-bg-color: var(--color-background-soft);
  --hidden-subject-text: color-mix(in srgb, var(--color-text) 52%, var(--color-background-mute));
  color: #777;
  color: var(--hidden-subject-text);
}
.competence-page :deep(.hidden-subject-row td.el-table__cell),
.competence-page :deep(.hidden-subject-row td.el-table__cell .cell) {
  color: inherit;
}
.competence-page :deep(.hidden-subject-row td.el-table__cell) { background-color: var(--color-background-mute); }
.subject-group-members { padding: 6px 8px; background: var(--color-background-soft); }
.competence-page :deep(.el-table__expanded-cell) { padding: 0; background: var(--color-background-soft); }
.competence-page :deep(.el-table__expand-icon) { color: var(--el-text-color-regular); }
.group-stat-switch { margin: 4px 0 10px; }
.group-stat-switch :deep(.el-radio-button__inner) { background: var(--color-background); color: var(--color-text); border-color: var(--color-border-hover); }
.group-stat-switch :deep(.el-radio-button__original-radio:checked + .el-radio-button__inner) { background: var(--el-color-primary); color: #fff; }
</style>
