<script lang="ts">
import { Options, Vue } from "vue-class-component"
import { ProfileStore, SubjectsStore, QuestionStore, TeachersStore } from "@/stores"
import type { SubjectInterface } from "@/interfaces/QuestionInterface"
import axios from "axios"
import type { AxiosResponse } from "axios"

@Options({
})
class EducationLevelComponent extends Vue {
  subjectsStore = SubjectsStore()
  questionStore = QuestionStore()
  teachersStore = TeachersStore()
  profileStore = ProfileStore()

  id_level: number = 0
  studentData: any[] = []
  latestSubjectPercent: Record<string | number, number> = {}

  get subjectList() {
    return this.subjectsStore.getSubjects.filter(el => el.education_level == this.id_level)
  }

  get subjectListByAcademicGroup() {
    return this.subjectList.filter(el => el.semestr <= this.profileStore.group.semestr)
  }

  getSubjectsByTeacher(teacher: number) {
    const filtered = this.subjectListByAcademicGroup.filter(el => el.teacher === teacher)
    if (filtered.length === 0) {
      return []
    }
    const ids = filtered.map(el => el.id).join(',')
    return [
      {
        id: ids,
        name_short: 'случайно',
        name_subject: 'случайно',
        subject_pdf: null,
        education_level: this.id_level,
        teacher,
      },
      ...filtered,
    ]
  }

  get teachers() {
    return this.teachersStore.getTeachers
  }





  handleSetSubject(subjectId: string | number) {
    this.$router.push({
      name: "show-subject",
      params: { id: String(subjectId) }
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

  get subjectIds(): number[] {
    const list = this.studentData || []

    if (this.subjectsStore.list.length === 0 || list.length === 0) {
      return []
    }

    const seenIds = new Set<number>()
    const subjects: number[] = []

    list.forEach(student => {
      const attempts = student.studentAttempts || []
      attempts.forEach((attempt: any) => {
        const questions = attempt.studentAttemptQuestions || []
        const firstQuestion = questions[0]

        if (!firstQuestion || seenIds.has(firstQuestion.id_question)) {
          return
        }
        seenIds.add(firstQuestion.id_question)

        const question = this.questionStore.getQuestion(firstQuestion.id_question)
        if (question?.value?.id_subject !== undefined) {
          const subjectId = Number(question.value.id_subject)
          if (!isNaN(subjectId) && !subjects.includes(subjectId)) {
            subjects.push(subjectId)
          }
        }
      })
    })

    return subjects
  }

  /**
   * Обновляет latestSubjectPercent: для каждого предмета берёт процент из последней попытки.
   * Вызывай этот метод после того, как studentsGroupData заполнится данными.
   */
  updateLatestPercent(): void {
    const result: Record<string, number> = {}
    const now = new Date()
    const monthAgo = now.getTime() - (7 * 24 * 60 * 60 * 1000)
    const list = this.studentData || []

    list.forEach(student => {
      const attempts = student.studentAttempts || []

      const attemptsPeriod = attempts.filter((attempt: any) => {
        const attemptDate = new Date(attempt.date_begin)
        if (attemptDate.getTime() < monthAgo) {
          return false
        }
        return true
      })

      attemptsPeriod
        // .filter((attempt: any) => attempt.attempt_type === "subject")
        .forEach((attempt: any) => {
          let questions = attempt.studentAttemptQuestions || []
          if (questions.length === 0) {
            return
          }
          if (attempt.attempt_type === "subject") {
            questions = [questions[0]]
          }
          const percentRaw = attempt.success_percent
          // На всякий случай нормализуем: если строка — парсим, если уже число — оставляем
          const percent = typeof percentRaw === 'string' ? Number(percentRaw) : Number(percentRaw)
          const subjectIdsSet = new Set<number>();
          for (const firstQuestion of questions) {
            const question = this.questionStore.getQuestion(firstQuestion.id_question)
            if (!question?.value?.id_subject) continue
            const subjectId = Number(question.value.id_subject)
            if (isNaN(subjectId)) continue
            subjectIdsSet.add(subjectId);
          }
          const subjectIds = [...subjectIdsSet].sort((a, b) => a - b).join(",")

          if (!isNaN(percent)) {
            result[subjectIds] = percent
          }
        })
    })

    this.latestSubjectPercent = result
  }

  async mounted() {
    this.id_level = parseInt(this.$route.params.id as string)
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
    <div class="page-intro">Начать тестирование по</div>
    <div class="teachers-subjects-list">
      <div v-for="teacher in teachers" :key="teacher.teacher_id" class="teacher-card">
        <div v-if="getSubjectsByTeacher(teacher.teacher_id).length > 0" class="subjects-list">
          <h2 class="teacher-name">{{ teacher.f }} {{ teacher.i }} {{ teacher.o }}</h2>
          <div class="subject-tiles">
            <div v-for="obj in getSubjectsByTeacher(teacher.teacher_id)" :key="obj.id" class="subject-tile">
              <button type="button" class="subject-title" :title="obj.name_subject"
                @click="handleSetSubject(obj.id)">
                {{ obj.name_short || obj.name_subject }}
              </button>
              <div class="subject-footer">
                <div class="subject-percent" :class="'percent-' + getSuccessTagType(latestSubjectPercent[obj.id] ?? 0)">
                  {{ latestSubjectPercent[obj.id] ?? 0 }}%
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

.subject-title:hover {
  background: #e1e9f4;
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
</style>
