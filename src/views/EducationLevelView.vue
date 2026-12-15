<script lang="ts">
import { Options, Vue } from "vue-class-component"
import { ProfileStore, SubjectsStore, TeachersStore, QuestionStore, CompetenceSetsStore, SubjectGroupsStore } from "@/stores"
import type { SubjectInterface } from "@/interfaces/QuestionInterface"
import { isAttemptType, CompetenceGroup, competenceGroupIds, competenceGroupName } from "@/interfaces/AttemptType"
import type { AttemptType } from "@/interfaces/AttemptType"
import axios from "axios"
import type { AxiosResponse } from "axios"

@Options({
  watch: { "$route.params.id": function (value: string) { this.id_level = Number(value) } },
})
class EducationLevelComponent extends Vue {
  subjectsStore = SubjectsStore()
  questionsStore = QuestionStore()
  teachersStore = TeachersStore()
  profileStore = ProfileStore()
  competenceSetsStore = CompetenceSetsStore()
  subjectGroupsStore = SubjectGroupsStore()

  id_level: number = 0
  showHiddenSubjects = (() => { try { return localStorage.getItem("akit.education.showHiddenSubjects") === "true" } catch { return false } })()
  setShowHiddenSubjects(value: boolean) {
    this.showHiddenSubjects = value
    try { localStorage.setItem("akit.education.showHiddenSubjects", String(value)) } catch { /* storage unavailable */ }
  }
  studentData: any[] = []
  latestSubjectPercent: Record<string, number> = {}

  get subjectList() {
    return this.subjectsStore.getSubjects.filter(el => el.education_level == this.id_level)
  }

  get completedSubjectList() {
    const currentSemester = Number(this.profileStore.group.semestr)
    if (!Number.isInteger(currentSemester) || currentSemester < 1) return []

    return this.subjectList.filter(subject => {
      const semester = Number(subject.semestr)
      return Number.isInteger(semester) && semester >= 1 && semester < currentSemester
    })
  }

  get subjectListByAcademicGroup() { return this.completedSubjectList.filter(s => Number(s.enabled) === 1) }

  // Только завершённые семестры: semestr — текущий семестр студента.
  get completedSemesters(): number[] {
    const group = this.profileStore.getUser?.group
    if (group && Number(group.education_level) !== this.id_level) return []
    const current = Number(this.profileStore.group.semestr)
    if (!Number.isInteger(current) || current < 1) return []
    const limit = this.id_level === 2 ? 4 : 8
    return Array.from({ length: Math.min(current - 1, limit) }, (_, i) => i + 1)
  }

  get completedCourses(): number[] {
    return this.completedSemesters.filter(n => n % 2 === 0).map(n => n / 2)
  }

  get questionSubjectIds(): Set<number> {
    return new Set(this.questionsStore.list.map(q => Number(q.id_subject)))
  }
  get availableTestSubjects() {
    return this.subjectListByAcademicGroup.filter(s => this.questionSubjectIds.has(Number(s.id)))
  }
  hasSemester(semester: number) { return this.availableTestSubjects.some(s => Number(s.semestr) === semester) }
  hasCourse(course: number) { return this.availableTestSubjects.some(s => Math.ceil(Number(s.semestr) / 2) === course) }
  get availableCompetenceGroups() {
    const ids = new Set(this.availableTestSubjects.map(s => Number(s.id)))
    const groups = new Set<string>()
    for (const q of this.questionsStore.list) {
      if (!ids.has(Number(q.id_subject))) continue
      for (const c of q.competences || []) {
        if (Number(c.competence_level) === this.id_level) groups.add(competenceGroupName(c.competence_name))
      }
    }
    return competenceGroupIds().filter(id => groups.has(CompetenceGroup[id]))
  }

  getCompetenceGroupLabel(id: CompetenceGroup): string {
    return CompetenceGroup[id]
  }

  get availableCompetenceSets() {
    if (!this.competenceSetsStore.loaded) return []
    const subjects = new Set(this.availableTestSubjects.map(s => Number(s.id)))
    const used = new Set<number>()
    for (const q of this.questionsStore.list) {
      if (!subjects.has(Number(q.id_subject))) continue
      for (const c of q.competences || []) {
        if (Number(c.competence_level) === this.id_level) used.add(Number(c.competence_id))
      }
    }
    return this.competenceSetsStore.list.filter(s => s.enabled === 1 && s.competence_set_level === this.id_level && s.competence_ids.some(id => used.has(id)))
  }

  get availableSubjectGroups() {
    if (!this.subjectGroupsStore.loaded) return []
    const ids = new Set(this.availableTestSubjects.map(s => Number(s.id)))
    return this.subjectGroupsStore.list.filter(g => g.enabled === 1 && g.subject_group_level === this.id_level && g.subject_ids.some(id => ids.has(id)))
  }
  subjectGroupTitle(name: string, ids: number[]) {
    return name + ': ' + this.subjectList.filter(s => ids.includes(Number(s.id))).map(s => s.name_subject).join(', ')
  }

  getHiddenSubjectsByTeacher(teacher: number) {
    if (!this.showHiddenSubjects) return []
    return this.completedSubjectList.filter(s => Number(s.teacher) === Number(teacher) && Number(s.enabled) !== 1)
      .map(s => ({ ...s, attempt_type: "subject" as const, attempt_type_id: s.id, hidden: true }))
  }

  hasTeacherQuestions(teacher: number) { return this.availableTestSubjects.some(s => Number(s.teacher) === Number(teacher)) }

  getSubjectsByTeacher(teacher: number) {
    const filtered = this.subjectListByAcademicGroup.filter(el => Number(el.teacher) === Number(teacher))
    const hidden = this.getHiddenSubjectsByTeacher(teacher)
    if (filtered.length === 0) return hidden
    return [
      {
        id: teacher,
        attempt_type: 'teacher' as const,
        attempt_type_id: teacher,
        name_short: 'случайно',
        name_subject: 'случайно',
        subject_pdf: null,
        education_level: this.id_level,
        teacher,
        hidden: false,
      },
      ...filtered.map(subject => ({
        ...subject,
        attempt_type: 'subject' as const,
        attempt_type_id: subject.id,
        hidden: false,
      })),
      ...hidden,
    ]
  }

  get teachers() {
    return this.teachersStore.getTeachers
  }





  handleSetSubject(type: AttemptType, id: number) {
    if (type === 'mix') {
      return this.$router.push({
        name: "show-testing-mix",
        params: { education_level: String(this.id_level) }
      })
    }
    this.$router.push({
      name: "show-testing",
      params: {
        education_level: String(this.id_level),
        attempt_type: type,
        attempt_type_id: String(id)
      }
    })
  }

  handleSubjectOpenPdf(subject: Pick<SubjectInterface, 'education_level' | 'teacher'> & { subject_pdf: string | null }) {
    if (!subject.subject_pdf) return
    window.open("/pdf/" + subject.education_level + "/" + subject.teacher + "/" + subject.subject_pdf, "_blank", "noreferrer");
  }

  handleSubjectOpenPdfKom(subject: Pick<SubjectInterface, 'education_level' | 'teacher'> & { subject_pdf: string | null }) {
    if (!subject.subject_pdf) return
    window.open("/pdf_kom/" + subject.education_level + "/" + subject.teacher + "/" + subject.subject_pdf, "_blank", "noreferrer");
  }

  getSuccessTagType(success: number | string): 'success' | 'warning' | 'danger' | 'info' {
    const normalized = typeof success === 'string' ? success.trim() : String(success)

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

  getAttemptKey(type: AttemptType, id: number | string): string {
    return `${type}:${id}`
  }

  /** Последняя попытка каждого типа и ID за последние 7 суток. */
  updateLatestPercent(): void {
    const result: Record<string, number> = {}
    const latest: Record<string, { date: number; id: number }> = {}
    const now = Date.now()
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000

    for (const student of this.studentData || []) {
      for (const attempt of student.studentAttempts || []) {
        const type = attempt.attempt_type
        if (!isAttemptType(type)) continue

        if (attempt.attempt_type_id == null || String(attempt.attempt_type_id).trim() === '') continue
        const id = Number(attempt.attempt_type_id)
        if (!Number.isInteger(id) || (type === 'mix' ? id !== 0 : id <= 0)) continue

        const date = new Date(attempt.date_begin).getTime()
        if (!Number.isFinite(date) || date < weekAgo || date > now) continue

        const raw = attempt.success_percent
        if (raw == null || String(raw).trim() === '') continue
        const percent = Number(raw)
        if (!Number.isFinite(percent) || percent < 0 || percent > 100) continue

        const key = this.getAttemptKey(type, id)
        const attemptId = Number(attempt.id) || 0
        const previous = latest[key]
        if (previous && (date < previous.date ||
          (date === previous.date && attemptId <= previous.id))) continue

        latest[key] = { date, id: attemptId }
        result[key] = percent
      }
    }

    this.latestSubjectPercent = result
  }

  async mounted() {
    this.id_level = parseInt(this.$route.params.id as string)
    void this.competenceSetsStore.load()
    void this.subjectGroupsStore.load()
    try {
      const profileStore = ProfileStore()
      const user = profileStore.getUser
      if (!user) {
        return
      }
      const response: AxiosResponse<any> = await axios.get('/analytic/student-summary', {
        params: { id: user.id }
      })
      this.studentData = response.data
      this.updateLatestPercent()
    } catch (error) {
      console.error('Ошибка загрузки аналитики:', error)
    }
  }


}
export default EducationLevelComponent;
</script>

<template>
  <div class="container education-level-page">
    <h1 v-if="id_level == 1">Бакалавриат</h1>
    <h1 v-else>Магистратура</h1>
    <section class="subjects-list general-testing" aria-label="Общие виды тестирования">
      <h2 class="teacher-name">Общие виды тестирования</h2>
      <div class="general-test-row">
        <div class="general-test-label">По курсам</div>
        <div class="subject-tiles">
          <div class="subject-tile">
            <button type="button" class="subject-title" :disabled="!availableTestSubjects.length" title="Тестирование по всем предметам"
              @click="handleSetSubject('mix', 0)">Все предметы</button>
            <div class="subject-footer">
              <div class="subject-percent" :class="'percent-' + getSuccessTagType(latestSubjectPercent[getAttemptKey('mix', 0)] ?? 0)">
                {{ (latestSubjectPercent[getAttemptKey('mix', 0)] ?? 0) + '%' }}
              </div>
            </div>
          </div>
          <div v-for="course in completedCourses" :key="course" class="subject-tile" :class="{ 'subject-tile-disabled': !hasCourse(course) }">
            <button type="button" class="subject-title" :disabled="!hasCourse(course)" @click="handleSetSubject('course', course)">Курс {{ course }}</button>
            <div class="subject-footer"><div class="subject-percent" :class="'percent-' + (hasCourse(course) ? getSuccessTagType(latestSubjectPercent[getAttemptKey('course', course)] ?? 0) : 'info')">{{ hasCourse(course) ? (latestSubjectPercent[getAttemptKey('course', course)] ?? 0) + '%' : '—' }}</div></div>
          </div>
        </div>
      </div>
      <div v-if="completedSemesters.length" class="general-test-row">
        <div class="general-test-label">По семестрам</div>
        <div class="subject-tiles">
          <div v-for="semester in completedSemesters" :key="semester" class="subject-tile" :class="{ 'subject-tile-disabled': !hasSemester(semester) }">
            <button type="button" class="subject-title" :disabled="!hasSemester(semester)" @click="handleSetSubject('semester', semester)">Семестр {{ semester }}</button>
            <div class="subject-footer"><div class="subject-percent" :class="'percent-' + (hasSemester(semester) ? getSuccessTagType(latestSubjectPercent[getAttemptKey('semester', semester)] ?? 0) : 'info')">{{ hasSemester(semester) ? (latestSubjectPercent[getAttemptKey('semester', semester)] ?? 0) + '%' : '—' }}</div></div>
          </div>
        </div>
      </div>
      <div v-if="availableCompetenceGroups.length" class="general-test-row">
        <div class="general-test-label">По группам компетенций</div>
        <div class="subject-tiles">
          <div v-for="group in availableCompetenceGroups" :key="group" class="subject-tile">
            <button type="button" class="subject-title" @click="handleSetSubject('competenceGroup', group)">{{ getCompetenceGroupLabel(group) }}</button>
            <div class="subject-footer"><div class="subject-percent" :class="'percent-' + getSuccessTagType(latestSubjectPercent[getAttemptKey('competenceGroup', group)] ?? 0)">{{ (latestSubjectPercent[getAttemptKey('competenceGroup', group)] ?? 0) + '%' }}</div></div>
          </div>
        </div>
      </div>
      <div v-if="availableCompetenceSets.length" class="general-test-row">
        <div class="general-test-label">По наборам компетенций</div>
        <div class="subject-tiles">
          <div v-for="set in availableCompetenceSets" :key="set.competence_set_id" class="subject-tile">
            <button type="button" class="subject-title" :title="set.competence_set_name" @click="handleSetSubject('competenceSet', set.competence_set_id)">{{ set.competence_set_name }}</button>
            <div class="subject-footer"><div class="subject-percent" :class="'percent-' + getSuccessTagType(latestSubjectPercent[getAttemptKey('competenceSet', set.competence_set_id)] ?? 0)">{{ (latestSubjectPercent[getAttemptKey('competenceSet', set.competence_set_id)] ?? 0) + '%' }}</div></div>
          </div>
        </div>
      </div>
      <div v-if="availableSubjectGroups.length" class="general-test-row">
        <div class="general-test-label">Группы предметов</div>
        <div class="subject-tiles">
          <div v-for="group in availableSubjectGroups" :key="group.subject_group_id" class="subject-tile">
            <button type="button" class="subject-title" :title="subjectGroupTitle(group.subject_group_name, group.subject_ids)" @click="handleSetSubject('subjectGroup', group.subject_group_id)">{{ group.subject_group_name }}</button>
            <div class="subject-footer"><div class="subject-percent" :class="'percent-' + getSuccessTagType(latestSubjectPercent[getAttemptKey('subjectGroup', group.subject_group_id)] ?? 0)">{{ (latestSubjectPercent[getAttemptKey('subjectGroup', group.subject_group_id)] ?? 0) + '%' }}</div></div>
          </div>
        </div>
      </div>
      <p v-if="subjectGroupsStore.failed" role="alert">Не удалось загрузить группы предметов.</p>
      <p v-if="competenceSetsStore.failed" role="alert">Не удалось загрузить наборы компетенций.</p>
    </section>
    <div class="page-intro subject-list-heading"><span>По преподавателям и предметам</span><el-checkbox :model-value="showHiddenSubjects" @change="setShowHiddenSubjects($event === true)">Показать скрытые</el-checkbox></div>
    <div class="teachers-subjects-list">
      <div v-for="teacher in teachers" :key="teacher.teacher_id" class="teacher-card">
        <div v-if="getSubjectsByTeacher(teacher.teacher_id).length > 0" class="subjects-list">
          <h2 class="teacher-name">{{ teacher.f }} {{ teacher.i }} {{ teacher.o }}</h2>
          <div class="subject-tiles">
            <div v-for="obj in getSubjectsByTeacher(teacher.teacher_id)" :key="getAttemptKey(obj.attempt_type, obj.attempt_type_id)" class="subject-tile" :class="{ 'hidden-subject-tile': obj.hidden, 'first-hidden-subject': obj.hidden && obj.attempt_type_id === getHiddenSubjectsByTeacher(teacher.teacher_id)[0]?.id }">
              <button type="button" class="subject-title" :disabled="obj.attempt_type === 'teacher' && !hasTeacherQuestions(teacher.teacher_id)" :title="obj.hidden ? obj.name_subject + ' (скрыт)' : obj.name_subject"
                @click="handleSetSubject(obj.attempt_type, obj.attempt_type_id)">
                {{ obj.name_short || obj.name_subject }}
              </button>
              <div class="subject-footer">
                <div class="subject-percent" :class="'percent-' + getSuccessTagType(latestSubjectPercent[getAttemptKey(obj.attempt_type, obj.attempt_type_id)] ?? 0)">
                  {{ (latestSubjectPercent[getAttemptKey(obj.attempt_type, obj.attempt_type_id)] ?? 0) + '%' }}
                </div>
                <button v-if="obj.subject_pdf" type="button" class="diagonal pdf-button"
                  title="Открыть PDF" :aria-label="'PDF: ' + obj.name_subject" @click="handleSubjectOpenPdf(obj)">
                  <el-icon><Document /></el-icon>
                </button>
                <button v-if="obj.subject_pdf" type="button" class="diagonal kom-button"
                  title="Открыть КОМ" :aria-label="'КОМ: ' + obj.name_subject" @click="handleSubjectOpenPdfKom(obj)">
                  <el-icon><Document /></el-icon>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.education-level-page {
  width: 100%;
  min-width: 0;
  padding-top: 8px;
  padding-bottom: 8px;
}

.education-level-page h1 {
  margin: 0 0 6px;
  font-size: 24px;
  line-height: 1.2;
}

.page-intro {
  margin: 0 0 4px;
  line-height: 1.25;
}

 .general-test-row { margin-top: 6px; }
.general-test-label { font-size: 13px; line-height: 1.25; margin-bottom: 3px; }

.teacher-card {
  margin: 0;
  padding: 0;
}

.subjects-list {
  margin: 0 0 10px;
  padding: 0;
}

.teacher-name {
  margin: 0 0 5px;
  font-size: 17px;
  line-height: 1.25;
}

.subject-tiles {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 6px 8px;
}

.subject-tile {
  /* Compact tile width: 7.8rem (20% smaller than 9.75rem). */
  box-sizing: border-box;
  flex: 0 1 7.8rem;
  min-width: min(100%, 7.8rem);
  max-width: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #dcdfe6;
  border-radius: 7px;
  background: #f0f2f5;
}

.subject-title {
  box-sizing: border-box;
  flex: 1;
  width: 100%;
  min-height: 28px;
  padding: 4px 6px;
  border: 0;
  background: #f0f2f5;
  color: #303133;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
  text-align: center;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: background-color .15s;
}

.subject-title:not(:disabled):hover {
  background: #e1e9f4;
}

.subject-tile-disabled {
  opacity: .6;
}

.subject-title:disabled {
  cursor: not-allowed;
  color: #606266;
}

.subject-footer {
  display: flex;
  min-height: 28px;
  border-top: 1px solid #dcdfe6;
}

.subject-percent {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2px;
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.percent-danger { background: #fde2e2; color: #c82c2c; }
.percent-warning { background: #faecd8; color: #a85d09; }
.percent-success { background: #e1f3d8; color: #247425; }
.percent-info { background: #e9e9eb; color: #606266; }

.diagonal {
  flex: 0 0 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-left: 1px solid rgba(255, 255, 255, .35);
  border-radius: 0;
  color: white;
  cursor: pointer;
  transition: filter .15s;
}

.pdf-button {
  background: repeating-linear-gradient(45deg, #409eff 0 10px, #66b1ff 10px 20px);
}

.kom-button {
  background: repeating-linear-gradient(45deg, #8055bd 0 10px, #a17bd5 10px 20px);
}

.diagonal .el-icon { font-size: 16px; }
.diagonal:hover { filter: brightness(.9); }
.subject-title:focus-visible, .diagonal:focus-visible {
  outline: 2px solid #303133;
  outline-offset: -3px;
}

@media (max-width: 480px) {
  .subject-tiles { gap: 5px 8px; }
  .subject-tile { flex-basis: 100%; }
}
.subject-list-heading { display:flex; align-items:center; flex-wrap:wrap; gap: 4px 16px; }
.hidden-subject-tile { opacity:.75; border-style:dashed; }
.first-hidden-subject { margin-left:12px; }
</style>
