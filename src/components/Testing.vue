<script lang="ts">
import { validAttemptId, isAttemptType, CompetenceGroup } from "@/interfaces/AttemptType"
import type { AttemptType } from "@/interfaces/AttemptType"
import { Options, Vue } from "vue-class-component"
import QuestionComponent from "../components/Question.vue"
import type { QuestionData, QuestionInterface } from "../interfaces/QuestionInterface.ts"
import axios from "axios"
import { ElMessage } from "element-plus"
import type { MessageParams } from "element-plus"
import { ProfileStore, SubjectsStore } from "@/stores";

@Options({
  props: {
    attempt_type: { type: String as () => AttemptType, required: true },
    attempt_type_id: { type: Number, required: true },
    test_title: { type: String, default: "" },
    questions: {
      type: Array as () => (QuestionData & Pick<QuestionInterface, "id_subject">)[],
      required: true,
    },
    id_subjects: {
      type: Array as () => number[],
      required: true,
    }
  },
  components: {
    QuestionComponent,
  },


  watch: {
    showQuestionSubjects: function (value: boolean) { try { localStorage.setItem("akit.showQuestionSubjects", String(value)) } catch {} },
    questionListMode: function (value: string) { try { localStorage.setItem("akit.questionListMode", value) } catch {} },
    showCompetences: function (value: boolean) { try { localStorage.setItem("akit.showCompetences", String(value)) } catch {} },
    'questions': function (newQuestions: QuestionData[]) {
      if (newQuestions && newQuestions.length > 0) {
        this.startTimer()
      }
    }
  }
})
class TestingComponent extends Vue {
  attempt_type!: AttemptType
  attempt_type_id!: number
  test_title!: string
  questions!: (QuestionData & Pick<QuestionInterface, "id_subject">)[]
  id_subjects!: number[]
  answers: Record<number, boolean | null> = {}
  showResults = false
  questionListMode: "numbers" | "compact" | "normal" | "description" = "normal"
  showQuestionSubjects = true
  showFullSubjectNames = false
  showCompetences = true

  subjectsStore = SubjectsStore()

  handleAnswerSubmitted(payload: {
    questionId: number;
    isCorrect: boolean | null;
    questionIndex: number;
  }) {
    this.answers[payload.questionId] = payload.isCorrect;
  }

  formatDateTime(date = new Date()) {
    const pad = (num: any) => num.toString().padStart(2, '0');

    const year = date.getFullYear();
    const month = pad(date.getMonth() + 1);
    const day = pad(date.getDate());
    const hours = pad(date.getHours());
    const minutes = pad(date.getMinutes());
    const seconds = pad(date.getSeconds());

    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  }

  showFinalResults() {
    if (this.showResults || !this.questions.length || !isAttemptType(this.attempt_type) ||
      !validAttemptId(this.attempt_type, this.attempt_type_id)) return
    this.stopTimer()
    this.showResults = true

    const profileStore = ProfileStore()
    const user = profileStore.getUser
    if (!user) {
      return
    }

    const startDate = new Date();
    startDate.setSeconds(startDate.getSeconds() - (this.totalTime - this.remainingTime))

    const data = {
      id_student: user.id,
      date_begin: this.formatDateTime(startDate),
      date_finish: this.formatDateTime(),
      success_percent: this.results.percentCorrect,
      attempt_type: this.attempt_type,
      attempt_type_id: this.attempt_type_id,
    }

    axios
      .post("/student-attempts", data)
      .then((response) => {
        console.log("попытка создана", response);
        const attempt = response.data.id
        this.questions.forEach(question => {
          const data = {
            id_student_attempt: attempt,
            id_question: question.id,
            statement: this.answers[question.id] ? 'succesfull' : 'failed',
          }
          axios
            .post("/student-attempt-questions", data)
            .then((response) => {
              console.log("ответ создан", response)
            })
            .catch((error) => {
              console.error("Ошибка!", error);
              ElMessage({
                message: "Ошибка сохранения!",
                type: "error",
              } as MessageParams);
            });

        })

        // this.answers[payload.questionId] = payload.isCorrect;
      })
      .catch((error) => {
        console.error("Ошибка!", error);
        ElMessage({
          message: "Ошибка сохранения!",
          type: "error",
        } as MessageParams);
      });

  }

  get results() {
    const totalQuestions = this.questions.length
    const answeredQuestions = Object.values(this.answers).filter(v => v !== null).length
    const correctAnswers = Object.values(this.answers).filter(Boolean).length
    const wrongAnswers = answeredQuestions - correctAnswers

    return {
      totalQuestions,
      answeredQuestions,
      correctAnswers,
      wrongAnswers,
      unansweredQuestions: totalQuestions - answeredQuestions,
      percentCorrect: totalQuestions ? Math.floor(correctAnswers / totalQuestions * 100) : 0,
    }
  }

  scrollToQuestion(index: number) {
    const questionElement = document.getElementById(`question-${index}`)
    if (questionElement) {
      questionElement.scrollIntoView({ behavior: "smooth" })
    }
  }

  getQuestionStatus(index: number): string {
    if (!this.showResults) {
      const question = this.questions[index];
      return this.answers[question.id] !== undefined && this.answers[question.id] !== null
        ? "answered"
        : "unanswered";
    }
    const question = this.questions[index]
    const answer = this.answers[question.id]

    if (answer === true) return "correct"
    if (answer === false) return "wrong"
    return "unanswered"
  }

  getQuestionStatusText(index: number): string {
    const status = this.getQuestionStatus(index)
    switch (status) {
      case "correct":
        return "✓ Правильно";
      case "wrong":
        return "✗ Неправильно";
      case "answered":
        return "Отвечен";
      default:
        return "Не отвечен";
    }
  }

  getTagType(percent: number) {
    if (percent >= 90) return 'success'
    if (percent >= 75) return 'primary'
    return 'danger'
  }

  get subjectById() {
    return new Map(this.subjectsStore.list.map(subject => [Number(subject.id), subject]))
  }

  get subjectsNames() {
    return this.subjectsStore.list
      .filter(el => this.id_subjects.includes(Number(el.id)))
  }


  get testingTitle(): string {
    if (this.test_title) return this.test_title
    switch (this.attempt_type) {
      case 'mix': return 'Тестирование по всем предметам'
      case 'teacher': return 'Тестирование по предметам преподавателя'
      case 'course': return `Тестирование по предметам курса ${this.attempt_type_id}`
      case 'semester': return `Тестирование по предметам семестра ${this.attempt_type_id}`
      case 'competence': return `Тестирование по компетенции №${this.attempt_type_id}`
      case 'competenceGroup': return `Тестирование по группе компетенций ${CompetenceGroup[this.attempt_type_id] ?? this.attempt_type_id}`
      default: return 'Тестирование по предмету'
    }
  }

  private totalTime: number = 0;
  private remainingTime: number = 0;
  private timerInterval: number | null = null;

  get formattedTime(): string {
    const minutes = Math.floor(this.remainingTime / 60);
    const seconds = this.remainingTime % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }

  get progressPercentage(): number {
    if (this.totalTime === 0) return 0;
    return ((this.totalTime - this.remainingTime) / this.totalTime) * 100;
  }

  startTimer(): void {
    this.stopTimer();
    if (this.showResults || !this.questions.length) return;
    this.totalTime = this.questions.length * 60;
    this.remainingTime = this.totalTime;

    this.timerInterval = setInterval(() => {
      if (this.remainingTime > 0) {
        this.remainingTime--;
      } else {
        this.stopTimer();
        this.onTimeUp();
      }
    }, 1000);
  }

  stopTimer(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  onTimeUp(): void {
    console.log('Время вышло!');
    this.showFinalResults()
  }




  mounted(): void {
    try { this.showCompetences = localStorage.getItem("akit.showCompetences") !== "false" } catch {}
    try {
      this.showQuestionSubjects = localStorage.getItem("akit.showQuestionSubjects") !== "false"
      const mode = localStorage.getItem("akit.questionListMode")
      if (mode === "numbers" || mode === "compact" || mode === "normal" || mode === "description") this.questionListMode = mode
    } catch {}
    if (this.questions.length) this.startTimer()
  }

  beforeUnmount(): void {
    this.stopTimer();
  }


}
export default TestingComponent;
</script>

<template>
  <div class="testing-layout">
    <main class="questions-main">
      <div class="test-heading">
        <h1>{{ testingTitle }}</h1>
        <div v-if="subjectsNames.length" class="test-subject-list">
          <div class="test-subject-toolbar">
            <span class="subject-count">Дисциплины · {{ subjectsNames.length }}</span>
            <el-button v-if="subjectsNames.length > 1" link type="primary" size="small" :aria-expanded="showFullSubjectNames"
              @click="showFullSubjectNames = !showFullSubjectNames">
              {{ showFullSubjectNames ? 'Свернуть список' : 'Полные названия' }}
            </el-button>
          </div>
          <div v-if="!showFullSubjectNames && subjectsNames.length > 1" class="test-short-names">
            <el-tag v-for="subject in subjectsNames" :key="subject.id" size="small" type="info"
              effect="plain" :title="subject.name_subject">
              {{ subject.name_short || subject.name_subject }}
            </el-tag>
          </div>
          <div v-else class="test-full-names-inline">
            <span v-for="subject in subjectsNames" :key="subject.id" class="full-name-item">
              {{ subject.name_subject }}
            </span>
          </div>
        </div>
      </div>
      <div v-for="(qData, index) in questions" :key="qData.id" :id="`question-${index}`">
        <QuestionComponent :qData="qData" :index="index" :showResults="showResults" :show-competences="showCompetences"
          :subject-name="showQuestionSubjects ? (subjectById.get(Number(qData.id_subject))?.name_short || subjectById.get(Number(qData.id_subject))?.name_subject || '') : ''"
          :subject-title="subjectById.get(Number(qData.id_subject))?.name_subject || ''" @answer-submitted="handleAnswerSubmitted"></QuestionComponent>
      </div>

      <div class="results-section" v-if="showResults">
        <h2>
          Результаты теста
          <el-tag :type="getTagType(results.percentCorrect)" effect="dark">
            {{ results.percentCorrect }}%
          </el-tag>
        </h2>
        <p><strong>Вид тестирования:</strong> {{ testingTitle }}</p>
        <div class="test-short-names report-subjects">
          <span v-for="subject in subjectsNames" :key="subject.id" :title="subject.name_subject">
            {{ subject.name_short || subject.name_subject }}
          </span>
        </div>
        <p>Всего вопросов: {{ results.totalQuestions }}</p>
        <p>Отвечено: {{ results.answeredQuestions }}</p>
        <p>Правильных ответов: {{ results.correctAnswers }}</p>
        <p>Неправильных ответов: {{ results.wrongAnswers }}</p>
        <p>Не отвечено: {{ results.unansweredQuestions }}</p>

        <div class="progress-container" v-if="results.totalQuestions > 0">
          <div class="progress-bar">
            <div class="progress-correct" :style="{ width: `${results.percentCorrect}%` }" :title="`Правильно: ${results.correctAnswers}`"></div>
            <div class="progress-wrong" :style="{ width: `${(results.wrongAnswers / results.totalQuestions) * 100}%` }" :title="`Неправильно: ${results.wrongAnswers}`"></div>
          </div>
          <div class="progress-labels">
            <span class="progress-label correct">Правильно: {{ results.correctAnswers }}</span>
            <span class="progress-label wrong">Неправильно: {{ results.wrongAnswers }}</span>
            <span class="progress-label unanswered">Не отвечено: {{ results.unansweredQuestions }}</span>
          </div>
        </div>
      </div>

      <button @click="showFinalResults" class="submit-btn" v-if="!showResults">
        Показать результаты
      </button>
    </main>

    <aside class="questions-sidebar">
      <div class="sidebar-test-info">
        <div class="sidebar-test-title">{{ testingTitle }}</div>
        <div class="sidebar-test-tags"><el-tag v-for="subject in subjectsNames" :key="subject.id" size="small" type="info" effect="plain" :title="subject.name_subject">{{ subject.name_short || subject.name_subject }}</el-tag></div>
        <div class="sidebar-display-settings">
          <div class="sidebar-switches">
            <label class="sidebar-setting">Предмет <el-switch v-model="showQuestionSubjects" size="small" aria-label="Показывать дисциплину у вопроса" /></label>
            <label class="sidebar-setting">Компетенции <el-switch v-model="showCompetences" size="small" aria-label="Показывать компетенции" /></label>
          </div>
          <div class="sidebar-mode-setting">
            <span>Вопросы</span>
            <div class="sidebar-mode-options" role="group" aria-label="Вид списка вопросов">
              <el-button size="small" :class="{ 'mode-active': questionListMode === 'numbers' }" :aria-pressed="questionListMode === 'numbers'" @click="questionListMode = 'numbers'" title="Только номера вопросов">123</el-button>
              <el-button size="small" :class="{ 'mode-active': questionListMode === 'compact' }" :aria-pressed="questionListMode === 'compact'" @click="questionListMode = 'compact'" title="Только номер и статус">№</el-button>
              <el-button size="small" :class="{ 'mode-active': questionListMode === 'normal' }" :aria-pressed="questionListMode === 'normal'" @click="questionListMode = 'normal'" title="Вопрос и статус">Кратко</el-button>
              <el-button size="small" :class="{ 'mode-active': questionListMode === 'description' }" :aria-pressed="questionListMode === 'description'" @click="questionListMode = 'description'" title="Вопрос, статус и описание">Текст</el-button>
            </div>
          </div>
        </div>
      </div>
      <div class="timer-container">
        <div class="timer-display">
          <span class="timer-value">{{ formattedTime }}</span>
          <span class="timer-label">до завершения теста</span>
        </div>
        <div class="progress-bar">
          <div class="progress-fill" :style="{ width: `${progressPercentage}%` }"></div>
        </div>
      </div>

      <h3 class="sidebar-list-heading">
        <span>Вопросы</span>
        <span class="sidebar-answered-count" title="Отвечено / Всего">{{ results.answeredQuestions }} / {{ results.totalQuestions }}</span>
      </h3>
      <div class="questions-sidebar-scroll" :class="{ 'compact-question-list': questionListMode === 'compact', 'numbers-question-list': questionListMode === 'numbers' }">
        <div v-for="(qData, index) in questions" :key="`sidebar-${qData.id}`" class="sidebar-question" :class="getQuestionStatus(index)" @click="scrollToQuestion(index)" :title="`Вопрос ${index + 1}: ${getQuestionStatusText(index)}`">
          <span class="question-number"><span>{{ questionListMode === 'compact' || questionListMode === 'numbers' ? '' : 'Вопрос ' }}{{ index + 1 }}</span>
            <span v-if="questionListMode !== 'numbers'" :class="questionListMode === 'compact' ? 'question-status-text' : 'question-status-badge'">{{ getQuestionStatusText(index) }}</span>
          </span>
          <span class="question-preview" v-if="questionListMode === 'description'">
            {{
              qData.content.description?.replace(/_{5,}/g, '_____') ||
              (qData.content.qDescription ? qData.content.qDescription[0] : "Нет описания")
            }}
          </span>
        </div>
      </div>

      <div class="sidebar-summary" v-if="showResults">
        <h4>Итого:
          <el-tag :type="getTagType(results.percentCorrect)" effect="dark">
            {{ results.percentCorrect }}%
          </el-tag>
        </h4>
        <div class="summary-item correct">
          <span class="summary-dot"></span>
          Правильных: {{ results.correctAnswers }}
        </div>
        <div class="summary-item wrong">
          <span class="summary-dot"></span>
          Неправильных: {{ results.wrongAnswers }}
        </div>
        <div class="summary-item unanswered">
          <span class="summary-dot"></span>
          Не отвечено: {{ results.unansweredQuestions }}
        </div>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.sidebar-test-info { font-size: 13px; line-height: 1.4; margin-bottom: 4px; }
.sidebar-test-title { font-weight: 600; overflow-wrap: anywhere; color: var(--color-heading); }
 .sidebar-display-settings {
  padding-top: 8px;
  margin-top: 8px;
  border-top: 1px solid var(--el-border-color-lighter);
  font-size: 12px;
  color: var(--color-text);
  display: grid;
  gap: 7px;
}
.sidebar-switches {
  display: grid;
  grid-template-columns: auto auto;
  justify-content: space-between;
  align-items: center;
  gap: 4px 8px;
}
.sidebar-setting, .sidebar-mode-setting { display: flex; align-items: center; gap: 6px; }
.sidebar-setting :deep(.el-switch) { --el-switch-on-color: var(--el-color-primary); }
.sidebar-mode-setting { justify-content: space-between; }
.sidebar-mode-setting > span { flex-shrink: 0; }
.sidebar-mode-options {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  flex: 1;
  min-width: 0;
  gap: 3px;
}
.sidebar-mode-options :deep(.el-button) {
  margin: 0;
  width: 100%;
  height: 26px;
  padding: 0 3px;
  font-size: 12px;
  font-weight: 400;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: var(--color-text);
  box-shadow: none;
}
.sidebar-mode-options :deep(.el-button:hover),
.sidebar-mode-options :deep(.el-button:focus-visible) {
  background: var(--color-background-mute);
  color: var(--color-heading);
}
.sidebar-mode-options :deep(.el-button.mode-active) {
  background: var(--color-background-mute);
  border-color: var(--color-border-hover);
  color: var(--color-heading);
  font-weight: 600;
}
.compact-question-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(112px, 1fr)); align-content: start; gap: 4px; }
.compact-question-list .sidebar-question { margin: 0; padding: 2px 4px; min-width: 0; }
.compact-question-list .question-number { font-size: 12px; }
.compact-question-list .question-status-text { font-size: 11px; white-space: normal; text-align: right; }
.numbers-question-list {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  align-content: start;
  gap: 4px;
}
.numbers-question-list .sidebar-question {
  margin: 0;
  padding: 3px 1px;
  min-width: 0;
  min-height: 24px;
  justify-content: center;
  border-left-width: 1px;
  box-sizing: border-box;
}
.numbers-question-list .question-number {
  justify-content: center;
  font-size: 12px;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
}
.numbers-question-list .sidebar-question:hover {
  transform: none;
  outline: 1px solid currentColor;
}



.test-subject-list { margin-top: 6px; }
.test-subject-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 12px; }
.subject-count { font-size: 12px; color: var(--el-text-color-secondary); }
.test-subject-toolbar :deep(.el-button) { margin: 0; padding: 2px 0; height: auto; }
.test-short-names { display: flex; flex-wrap: wrap; gap: 4px 8px; margin-top: 6px; }
.test-short-names > span:not(.el-tag) { padding: 2px 6px; border: 1px solid currentColor; border-radius: 4px; font-size: 0.9em; }
.report-subjects { color: #333; margin-bottom: 12px; }

#educationTypeSelect {
  display: flex;

  div {
    width: 400px;
    margin: 0px auto;
    text-align: center;
    cursor: pointer;

    img {
      max-height: 250px;
      border: 2px solid #2b2b2b;
      border-radius: 10%;
    }
  }
}

.testing-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 270px);
  align-items: start;
  gap: 20px;
  width: 100%;
  min-width: 0;
}
.questions-main { min-width: 0; width: 100%; }
.questions-main > div { min-width: 0; overflow-wrap: anywhere; }
.test-heading { margin-bottom: 16px; }
.test-heading h1 { font-size: clamp(20px, 2vw, 28px); line-height: 1.3; }
.test-full-names-inline {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 14px;
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.45;
}
.full-name-item {
  overflow-wrap: anywhere;
}
.full-name-item:not(:last-child)::after {
  content: '•';
  margin-left: 14px;
  color: var(--el-text-color-secondary);
}
.questions-sidebar {
  min-width: 0;
  width: 100%;
  box-sizing: border-box;
  padding: 10px;
  background: var(--color-background-soft);
  border: 1px solid var(--color-border);
  border-radius: 8px;
  position: sticky;
  top: 12px;
  max-height: calc(100vh - 24px);
  max-height: calc(100dvh - 24px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--color-text);
}
.questions-sidebar > * { flex-shrink: 0; min-width: 0; }
.questions-sidebar-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; padding-right: 10px; box-sizing: border-box; }
.sidebar-test-tags { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 3px; margin-top: 5px; min-width: 0; }
.sidebar-test-tags :deep(.el-tag), .test-short-names :deep(.el-tag) {
  flex: 0 0 auto;
  max-width: 100%;
  min-height: 22px;
  height: auto;
  padding: 3px 7px;
  line-height: 1.3;
  white-space: normal;
  --el-tag-bg-color: var(--color-background-mute);
  --el-tag-border-color: var(--color-border-hover);
  --el-tag-text-color: var(--color-text);
}
.sidebar-test-tags :deep(.el-tag__content), .test-short-names :deep(.el-tag__content) { min-width: 0; overflow-wrap: anywhere; white-space: normal; }
/* Only plain report spans use the legacy border treatment. */
.test-short-names :deep(.el-tag span) { padding: 0; border: 0; font-size: inherit; }
.questions-sidebar h3 {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px;
  margin-top: 0;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--color-border);
  color: var(--color-heading);
}
.sidebar-list-heading {
  font-size: 15px;
  font-weight: 500;
}
.sidebar-answered-count {
  font-size: 12px;
  font-weight: 400;
  color: var(--el-text-color-secondary, var(--color-text));
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.sidebar-question {
  padding: 1px 5px;
  margin: 8px 0;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  font-size: 14px;
  display: flex;
  flex-direction: column;
  border: 1px solid transparent;
  position: relative;
}

.sidebar-question:hover {
  transform: translateX(3px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
}

.sidebar-question.unanswered {
  background: #f0f0f0;
  color: #666;
  border-left: 4px solid #ccc;
}

.sidebar-question.answered {
  background: #e3f2fd;
  color: #1565c0;
  border-left: 4px solid #2196f3;
}

.sidebar-question.correct {
  background: #e8f5e9;
  color: #2e7d32;
  border-left: 4px solid #4caf50;
  border: 1px solid #4caf50;
}

.sidebar-question.wrong {
  background: #ffebee;
  color: #c62828;
  border-left: 4px solid #f44336;
  border: 1px solid #f44336;
}

.question-number {
  font-weight: bold;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 3px;
  font-size: 14px;
}

.question-status-text {
  font-size: 12px;
  font-weight: normal;
  color: inherit;
  flex-shrink: 1;
  min-width: 0;
}

.question-status-badge {
  font-size: 12px;
  padding: 1px 6px;
  border-radius: 5px;
  flex-shrink: 1;
  min-width: 0;
}

.sidebar-question.correct .question-status-badge {
  background: #4caf50;
  color: white;
}

.sidebar-question.wrong .question-status-badge {
  background: #f44336;
  color: white;
}

.sidebar-question.answered .question-status-badge {
  background: #2196f3;
  color: white;
}

.sidebar-question.unanswered .question-status-badge {
  background: #ccc;
  color: #666;
}

.question-preview {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.4;
  margin-top: 5px;
}

.submit-btn {
  margin: 25px 0;
  padding: 12px 24px;
  background-color: #4caf50;
  color: white;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 16px;
  font-weight: 600;
  transition: all 0.3s;
}

.submit-btn:hover {
  background-color: #45a049;
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(76, 175, 80, 0.3);
}

.results-section {
  margin-top: 30px;
  padding: 20px;
  border: 1px solid #ddd;
  border-radius: 8px;
  background: #f9f9f9;
}

.results-section h2 {
  color: #333;
  margin-top: 0;
}

.results-section p {
  margin: 8px 0;
  font-size: 16px;
  color: #333;
}

.progress-container {
  margin-top: 20px;
}

.progress-bar {
  height: 24px;
  background: #e0e0e0;
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  margin-bottom: 10px;
}

.progress-correct {
  background: #4caf50;
  height: 100%;
  transition: width 0.5s ease;
}

.progress-wrong {
  background: #f44336;
  height: 100%;
  transition: width 0.5s ease;
}

.progress-labels {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 14px;
}

.progress-label.correct {
  color: #4caf50;
  font-weight: bold;
}

.progress-label.wrong {
  color: #f44336;
  font-weight: bold;
}

.progress-label.unanswered {
  color: #666;
}

.sidebar-summary {
  margin-top: 20px;
  padding-top: 15px;
  border-top: 1px solid var(--color-border);
  line-height: 1em;
}

.sidebar-summary h4 {
  color: var(--color-heading);
  margin-top: 0;
  margin-bottom: 10px;
}

.summary-item {
  display: flex;
  align-items: center;
  margin: 5px 0;
  padding: 5px;
  border-radius: 4px;
  font-size: 14px;
}

.summary-item.correct {
  color: var(--el-color-success);
}

.summary-item.wrong {
  color: var(--el-color-danger);
}

.summary-item.unanswered {
  color: var(--color-text);
}

.summary-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  margin-right: 8px;
}

.summary-item.correct .summary-dot {
  background: #4caf50;
}

.summary-item.wrong .summary-dot {
  background: #f44336;
}

.summary-item.unanswered .summary-dot {
  background: #ccc;
}

/* The app grid reserves the real height of the profile row. */
@media (min-width: 901px) and (min-height: 600px) {
  .testing-layout { height: 100%; min-height: 0; align-items: stretch; }
  .questions-main { min-height: 0; overflow-y: auto; overflow-x: hidden; padding-right: 8px; }
  .questions-sidebar { position: static; top: auto; height: 100%; min-height: 0; max-height: none; }
}

/* On short screens keep all controls accessible in normal page flow. */
@media (min-width: 901px) and (max-height: 599px) {
  .questions-sidebar { position: static; max-height: none; overflow: visible; }
  .questions-sidebar-scroll { max-height: 240px; }
}

@media (max-width: 900px) {
  .testing-layout { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .questions-sidebar { position: static; grid-row: 1; max-height: none; overflow: visible; }
  .questions-sidebar-scroll { max-height: 180px; }
  .results-section { width: 100%; }
}

.timer-container {
  text-align: center;
  margin: 6px 0 4px;
}

.timer-display {
  margin-bottom: 6px;
}

.timer-value {
  font-size: 2em;
  font-weight: bold;
  color: #e74c3c;
}

.timer-label {
  display: block;
  color: var(--el-text-color-secondary);
  font-size: 0.85em;
}

.progress-bar {
  height: 8px;
  background: #eee;
  border-radius: 4px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #e74c3c, #f39c12);
  transition: width 0.3s ease;
}
</style>
