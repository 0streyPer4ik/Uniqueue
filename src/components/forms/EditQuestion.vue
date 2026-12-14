<script lang="ts">
import { Options, Vue } from "vue-class-component";
import CompetencePicker from '@/components/CompetencePicker.vue'
import { QuestionStore, SubjectsStore } from '@/stores'
import type { CompetenceInterface, QuestionInterface, SubjectInterface } from '@/interfaces/QuestionInterface'
import axios from "axios";
import type { AxiosResponse } from "axios";
import { ElMessage } from "element-plus";
import { ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from "@element-plus/icons-vue";

interface QDataContent {
  description: string;
  answers: Answer[];
  qDescription?: string[];
  answersType2?: AnswerType2[];
  answersType3?: AnswerType3[];
  correctAnswer?: string[] | string;
  correctAnswerType4?: string;
}

interface Answer {
  text: string;
  isCorrect: boolean;
}

interface AnswerType2 {
  text: string;
  matches: string;
}

interface AnswerType3 {
  text: string;
  correctPosition: number;
}

interface Question {
  competences?: CompetenceInterface[]
  id: number;
  id_question_type: number;
  content: QDataContent | string;
  id_subject: number;
}

@Options({
  watch: { "$route.params.id": function () { this.loadQuestion() } },
  components: {
    CompetencePicker,
    ArrowUp,
    ArrowDown,
    ArrowLeft,
    ArrowRight,
  },
})
class QuestionType1Component extends Vue {
  id: number = 0;
  loadingQuestion = false;
  loadSerial = 0;
  subjectsStore = SubjectsStore()
  fallbackSubjectName = ''
  get subjectName(): string {
    if (this.loadingQuestion || this.question.id !== this.id) return ''
    return this.subjectsStore.list.find(s => Number(s.id) === Number(this.question.id_subject))?.name_subject || this.fallbackSubjectName || `Предмет № ${this.question.id_subject}`
  }
  get questionOptions() {
    return this.questionStore.list.map(q => ({ id: Number(q.id), label: `${q.id} — ${q.content.description || q.content.qDescription?.join(' ') || 'Без описания'}` }))
  }
  get questionIndex(): number {
    return this.questionOptions.findIndex(q => q.id === this.id)
  }
  get previousQuestionId(): number | undefined {
    return this.questionIndex > 0 ? this.questionOptions[this.questionIndex - 1]?.id : undefined
  }
  get nextQuestionId(): number | undefined {
    return this.questionIndex >= 0 ? this.questionOptions[this.questionIndex + 1]?.id : undefined
  }
  moveQuestion(direction: number) {
    const id = direction < 0 ? this.previousQuestionId : this.nextQuestionId
    if (id !== undefined) this.selectQuestion(id)
  }
  selectQuestion(id: number) {
    if (!this.saving && !this.loadingQuestion && id > 0 && id !== this.id) this.$router.push({ name: 'edit', params: { id: String(id) } })
  }
  competenceIds: number[] = []
  competenceReady = false
  saving = false
  questionStore = QuestionStore()
  question: Question = {
    id: 0,
    id_question_type: 1,
    content: {
      description: "",
      answers: [
        { text: "", isCorrect: false },
        { text: "", isCorrect: false },
        { text: "", isCorrect: false },
        { text: "", isCorrect: false },
        { text: "", isCorrect: false },
      ],
      qDescription: [],
      answersType2: [],
      answersType3: [],
      correctAnswer: [],
    },
    id_subject: 0,
  };

  mounted() { this.loadQuestion() }
  async loadQuestion() {
    const serial = ++this.loadSerial
    const id = Number(this.$route.params.id)
    this.id = Number.isSafeInteger(id) && id > 0 ? id : 0
    this.loadingQuestion = true
    this.competenceIds = []
    this.fallbackSubjectName = ''
    try {
      if (!this.id) return
      const response: AxiosResponse<Question> = await axios.get('/questions/' + this.id)
      if (serial !== this.loadSerial) return
      this.question = response.data
      if (!Array.isArray(this.question.competences)) throw new Error('Backend did not return competences')
      this.competenceIds = this.question.competences.map(c => Number(c.competence_id))
      this.transformQuestionContent()
      const subjectId = Number(this.question.id_subject)
      if (subjectId > 0 && !this.subjectsStore.list.some(s => Number(s.id) === subjectId)) {
        void axios.get<SubjectInterface>(`/subjects/${subjectId}`).then(({ data }) => {
          if (serial === this.loadSerial) this.fallbackSubjectName = data.name_subject || ''
        }).catch(error => console.warn('Не удалось загрузить название предмета', error))
      }
    } catch (error) {
      if (serial === this.loadSerial) { this.question.id = 0; ElMessage.error('Не удалось загрузить вопрос и компетенции'); console.error(error) }
    } finally { if (serial === this.loadSerial) this.loadingQuestion = false }
  }

  transformQuestionContent() {
    if (typeof this.question.content === "string") {
      try {
        const parsedContent = JSON.parse(this.question.content);
        // Ensure all required fields are present
        this.question.content = {
          description: parsedContent.description || "",
          answers: parsedContent.answers || [],
          qDescription: parsedContent.qDescription || [],
          answersType2: parsedContent.answersType2 || [],
          answersType3: parsedContent.answersType3 || [],
          correctAnswer:
            parsedContent.correctAnswer || (this.question.id_question_type === 4 ? "" : []),
        };
      } catch (e) {
        console.error("Ошибка парсинга content", e);
        this.question.content = {
          description: "",
          answers: [],
          qDescription: [],
          answersType2: [],
          answersType3: [],
          correctAnswer: this.question.id_question_type === 4 ? "" : [],
        };
      }
    }

    // Ensure proper typing based on question type
    if (this.question.id_question_type === 1) {
      if (!Array.isArray(this.question.content.answers)) {
        this.question.content.answers = [
          { text: "", isCorrect: false },
          { text: "", isCorrect: false },
          { text: "", isCorrect: false },
          { text: "", isCorrect: false },
          { text: "", isCorrect: false },
        ];
      }
    } else if (this.question.id_question_type === 2) {
      if (!this.question.content.qDescription) {
        this.question.content.qDescription = [];
      }
      if (!this.question.content.answersType2) {
        this.question.content.answersType2 = [];
      }
    } else if (this.question.id_question_type === 3) {
      if (!this.question.content.answersType3) {
        this.question.content.answersType3 = [];
      }
    } else if (this.question.id_question_type === 4) {
      if (typeof this.question.content.correctAnswer !== "string") {
        this.question.content.correctAnswer = "";
      }
    } else if (this.question.id_question_type === 5) {
      if (!Array.isArray(this.question.content.correctAnswer)) {
        this.question.content.correctAnswer = [];
      }
    }
  }

  // Methods for type 1 questions
  addAnswer() {
    if (this.question && typeof this.question.content !== "string") {
      this.question.content.answers.push({ text: "", isCorrect: false });
    }
  }

  removeAnswer(index: number) {
    if (this.question && typeof this.question.content !== "string") {
      this.question.content.answers.splice(index, 1);
    }
  }

  resetCorrectAnswers() {
    if (this.question && typeof this.question.content !== "string") {
      this.question.content.answers.forEach((answer) => {
        answer.isCorrect = false;
      });
    }
  }

  // Methods for type 2 questions
  addQuestion() {
    if (
      this.question &&
      typeof this.question.content !== "string" &&
      this.question.content.qDescription
    ) {
      this.question.content.qDescription.push("");
    }
  }

  removeQuestion(index: number) {
    if (
      this.question &&
      typeof this.question.content !== "string" &&
      this.question.content.qDescription
    ) {
      const removedQuestion = this.question.content.qDescription[index];
      this.question.content.qDescription.splice(index, 1);

      if (this.question.content.answersType2) {
        this.question.content.answersType2.forEach((answer) => {
          if (answer.matches === removedQuestion) {
            answer.matches = "";
          }
        });
      }
    }
  }

  removeAnswerType2(index: number) {
    if (
      this.question &&
      typeof this.question.content !== "string" &&
      this.question.content.answersType2
    ) {
      this.question.content.answersType2.splice(index, 1);
    }
  }

  moveItem(index: number, direction: number) {
    if (
      this.question &&
      typeof this.question.content !== "string" &&
      this.question.content.answersType2
    ) {
      const newIndex = index + direction;

      if (newIndex >= 0 && newIndex < this.question.content.answersType2.length) {
        const newAnswers = [...this.question.content.answersType2];
        [newAnswers[index], newAnswers[newIndex]] = [newAnswers[newIndex], newAnswers[index]];
        this.question.content.answersType2 = newAnswers;
      }
    }
  }

  addAnswerType2() {
    if (this.question && typeof this.question.content !== "string") {
      if (!this.question.content.answersType2) {
        this.question.content.answersType2 = [];
      }
      this.question.content.answersType2.push({ text: "", matches: "" });
    }
  }

  addAnswerType3() {
    if (this.question && typeof this.question.content !== "string") {
      if (!this.question.content.answersType3) {
        this.question.content.answersType3 = [];
      }
      this.question.content.answersType3.push({ text: "", correctPosition: 0 });
    }
  }

  addCorrectAnswer() {
    if (this.question && typeof this.question.content !== "string") {
      if (!Array.isArray(this.question.content.correctAnswer)) {
        this.question.content.correctAnswer = [];
      }
      (this.question.content.correctAnswer as string[]).push("");
    }
  }

  removeCorrectAnswer(index: number) {
    if (
      this.question &&
      typeof this.question.content !== "string" &&
      Array.isArray(this.question.content.correctAnswer)
    ) {
      this.question.content.correctAnswer.splice(index, 1);
    }
  }

  removeAnswerType3(index: number) {
    if (
      this.question &&
      typeof this.question.content !== "string" &&
      this.question.content.answersType3
    ) {
      this.question.content.answersType3.splice(index, 1);
    }
  }

  saveQuestion() {
    if (!this.competenceReady || this.saving || this.loadingQuestion || !this.id || this.question.id !== this.id) return

    if (this.question) {
      let contentToSave;

      if (typeof this.question.content === "string") {
        try {
          contentToSave = JSON.parse(this.question.content);
        } catch (e) {
          console.error("Error parsing content", e);
          return;
        }
      } else {
        if (this.question.id_question_type === 1) {
          contentToSave = {
            description: this.question.content.description,
            answers: this.question.content.answers.map((answer) => ({
              text: answer.text,
              isCorrect: answer.isCorrect,
            })),
          };
        } else if (this.question.id_question_type === 2) {
          contentToSave = {
            description: this.question.content.description,
            qDescription: this.question.content.qDescription,
            answersType2: this.question.content.answersType2,
          };
        } else if (this.question.id_question_type === 3) {
          contentToSave = {
            description: this.question.content.description,
            answersType3: this.question.content.answersType3,
          };
        } else if (this.question.id_question_type === 4) {
          contentToSave = {
            description: this.question.content.description,
            correctAnswer: this.question.content.correctAnswer,
          };
        } else if (this.question.id_question_type === 5) {
          contentToSave = {
            description: this.question.content.description,
            correctAnswer: this.question.content.correctAnswer,
          };
        }
      }

      const updatedQuestion = {
        ...this.question,
        content: JSON.stringify(contentToSave),
        competence_ids: [...this.competenceIds],
      };

      this.saving = true
      axios
        .put("/questions/" + this.id, updatedQuestion)
        .then((response) => {
          const q = response.data
          this.questionStore.addQuestion({ ...q, content: typeof q.content === "string" ? JSON.parse(q.content) : q.content } as QuestionInterface)
          ElMessage({
            message: "Успешно сохранено!",
            type: "success",
          });
        })
        .catch((error) => {
          console.error("Ошибка!", error);
          ElMessage({
            message: "Ошибка при сохранении!",
            type: "error",
          });
        }).finally(() => { this.saving = false });
    }
  }
}
export default QuestionType1Component;
</script>

<template>
  <div>
    <h2>Редактировать вопрос № {{ id }}</h2>
    <div class="question-navigation">
      <el-tooltip content="Предыдущий вопрос" placement="top">
        <el-button aria-label="Предыдущий вопрос" :disabled="saving || loadingQuestion || previousQuestionId === undefined" @click="moveQuestion(-1)"><el-icon><ArrowLeft /></el-icon></el-button>
      </el-tooltip>
      <el-select :model-value="id" filterable :disabled="saving || loadingQuestion" @change="selectQuestion" placeholder="Найти вопрос по номеру или тексту" class="question-selector">
        <el-option v-for="q in questionOptions" :key="q.id" :value="q.id" :label="q.label" />
      </el-select>
      <el-tooltip content="Следующий вопрос" placement="top">
        <el-button aria-label="Следующий вопрос" :disabled="saving || loadingQuestion || nextQuestionId === undefined" @click="moveQuestion(1)"><el-icon><ArrowRight /></el-icon></el-button>
      </el-tooltip>
    </div>
    <div v-if="subjectName" class="question-subject-name">Предмет: {{ subjectName }}</div>
    <CompetencePicker v-model="competenceIds" :subject-id="question.id_subject" :disabled="loadingQuestion || saving" @ready="competenceReady = $event" />
    <h3>Тип {{ question.id_question_type }}</h3>
    <br />

    <div v-if="question.id_question_type === 1 && typeof question.content !== 'string'">
      <el-input v-model="question.content.description" type="textarea" placeholder="Описание вопроса" style="width: 100%; margin-bottom: 15px" />

      <div v-for="(answer, index) in question.content.answers" :key="index" style="margin-bottom: 10px">
        <el-input v-model="answer.text" style="width: 800px">
          <template #prepend>
            <el-checkbox v-model="answer.isCorrect"></el-checkbox>
          </template>
          <template #append>
            <el-button @click="removeAnswer(index)" type="danger" size="small">Удалить</el-button>
          </template>
        </el-input>
      </div>

      <el-button @click="addAnswer">Добавить ответ</el-button>
      <el-button @click="resetCorrectAnswers">Сбросить правильные ответы</el-button>
      <el-button type="primary" @click="saveQuestion" :disabled="!competenceReady || loadingQuestion || question.id !== id" :loading="saving">Сохранить</el-button>
    </div>

    <div v-else-if="question.id_question_type === 2 && typeof question.content !== 'string'">
      <el-input v-model="question.content.description" placeholder="Описание вопроса" style="width: 100%; margin-bottom: 15px" />

      <div v-if="typeof question.content !== 'string' && question.content.qDescription">
        <h4>Вопросы:</h4>
        <div v-for="(qDescription, index) in question.content.qDescription" :key="'q' + index" style="margin-bottom: 10px">
          <el-input v-model="question.content.qDescription[index]" placeholder="Вопрос" style="width: 800px">
            <template #append>
              <el-button @click="removeQuestion(index)" type="danger" size="small">Удалить</el-button>
            </template>
          </el-input>
        </div>
        <el-button @click="addQuestion" type="" style="margin-bottom: 15px" :disabled="typeof question.content === 'string'">
          Добавить вопрос
        </el-button>
      </div>

      <h4>Ответы:</h4>
      <div v-for="(answer, index) in question.content.answersType2" :key="'a' + index" style="margin-bottom: 15px">
        <div style="display: flex; align-items: center">
          <el-input v-model="answer.text" placeholder="Ответ" style="flex: 1; margin-right: 10px"></el-input>
          <el-select v-model="answer.matches" placeholder="Соответствующий вопрос" style="width: 200px; margin-right: 10px">
            <el-option v-for="(qDescription, qIndex) in question.content.qDescription" :key="'match' + qIndex" :value="qDescription" :label="qDescription"></el-option>
          </el-select>
          <el-button @click="removeAnswerType2(index)" type="danger" size="small">
            Удалить
          </el-button>
        </div>
      </div>
      <el-button @click="addAnswerType2" type="">Добавить ответ</el-button>
      <el-button type="primary" @click="saveQuestion" :disabled="!competenceReady || loadingQuestion || question.id !== id" :loading="saving">Сохранить</el-button>
    </div>

    <div v-else-if="question.id_question_type === 3 && typeof question.content !== 'string'" class="question-type-3-editor">
      <el-input type="textarea" v-model="question.content.description" placeholder="Описание вопроса" class="question-description-input" />

      <h4>Ответы:</h4>
      <div v-for="(answer, index) in question.content.answersType3" :key="'a3' + index" class="answer-item">
        <div class="answer-container">
          <el-input v-model="answer.text" placeholder="Текст ответа" class="answer-input" />
          <el-input v-model.number="answer.correctPosition" type="number" placeholder="Правильная позиция" class="answer-position-input" min="0" :max="question.content.answersType3 ? question.content.answersType3.length - 1 : 0" />
          <el-button @click="removeAnswerType3(index)" type="danger" size="small">Удалить</el-button>
        </div>
      </div>
      <el-button @click="addAnswerType3" class="add-answer-button">Добавить ответ</el-button>
      <el-button type="primary" @click="saveQuestion" :disabled="!competenceReady || loadingQuestion || question.id !== id" :loading="saving">Сохранить</el-button>
    </div>

    <div v-else-if="question.id_question_type === 4 && typeof question.content !== 'string'" class="question-type-4-editor">
      <el-input v-model="question.content.description" type="textarea" placeholder="Описание вопроса" class="question-description-input" />

      <el-input v-model="question.content.correctAnswer" placeholder="Правильный ответ" class="correct-answer-input" />

      <el-button type="primary" @click="saveQuestion" :disabled="!competenceReady || loadingQuestion || question.id !== id" :loading="saving">Сохранить</el-button>
    </div>

    <div v-else-if="question.id_question_type === 5 && typeof question.content !== 'string'" class="question-type-5-editor">
      <el-input v-model="question.content.description" type="textarea" placeholder="Описание вопроса" class="question-description-input" />

      <h4>Правильные ответы:</h4>
      <div v-if="
        Array.isArray(question.content.correctAnswer) && question.content.correctAnswer.length
      ">
        <div v-for="(answer, index) in question.content.correctAnswer" :key="'ca' + index" class="correct-answer-item">
          <el-input v-model="question.content.correctAnswer[index]" placeholder="Правильный ответ" class="correct-answer-input">
            <template #append>
              <el-button @click="removeCorrectAnswer(index)" type="danger" size="small">
                Удалить
              </el-button>
            </template>
          </el-input>
        </div>
      </div>

      <el-button @click="addCorrectAnswer" class="add-correct-answer-button">Добавить ответ</el-button>
      <el-button type="primary" @click="saveQuestion" :disabled="!competenceReady || loadingQuestion || question.id !== id" :loading="saving">Сохранить</el-button>
    </div>
  </div>
</template>

<style scoped>
.question-navigation { display: flex; align-items: center; gap: 6px; width: 100%; min-width: 0; }
.question-navigation .el-button { flex: 0 0 auto; margin: 0; }
.question-selector { flex: 1 1 0; min-width: 0; }
.question-subject-name { margin-top: 8px; color: var(--color-text, inherit); overflow-wrap: anywhere; }

.question-description-input {
  width: 100%;
  margin-bottom: 15px;
}

.question-item {
  margin-bottom: 10px;
}

.question-input {
  width: 800px;
}

.answer-item {
  margin-bottom: 15px;
}

.answer-container {
  display: flex;
  align-items: center;
}

.answer-input {
  flex: 1;
  margin-right: 10px;
}

.answer-match-select {
  width: 200px;
  margin-right: 10px;
}

.add-question-button {
  margin-bottom: 15px;
}

.question-type-3-editor {
  /* Add CSS classes for consistent styling */
}

.answer-container {
  display: flex;
  align-items: center;
  margin-bottom: 10px;
}

.answer-input {
  flex: 1;
  margin-right: 10px;
}

.answer-position-input {
  width: 150px;
  margin-right: 10px;
}

.question-description-input {
  width: 100%;
  margin-bottom: 15px;
}

.correct-answer-input {
  width: 500px;
}
</style>
