<script lang="ts">
import { Options, Vue } from "vue-class-component"
import type { QuestionData } from "../interfaces/QuestionInterface.ts"
import QuestionType1Component from "./QuestionType1.vue"
import QuestionType2Component from "./QuestionType2.vue"
import QuestionType3Component from "./QuestionType3.vue"
import QuestionType4Component from "./QuestionType4.vue"
import QuestionType5Component from "./QuestionType5.vue"





@Options({
  props: {
    qData: {
      type: Object as () => QuestionData,
      required: true,
    },
    index: {
      type: Number,
      required: true,
    },
    subjectName: { type: String, default: "" },
    subjectTitle: { type: String, default: "" },
    showCompetences: {
      type: Boolean,
      default: false,
    },
    showResults: {
      type: Boolean,
      default: false,
    },
  },
  components: {
    QuestionType1Component,
    QuestionType2Component,
    QuestionType3Component,
    QuestionType4Component,
    QuestionType5Component,
  },
  emits: ["answer-submitted"],
})
class QuestionComponent extends Vue {
  qData!: QuestionData
  index!: number
  showResults!: boolean
  showCompetences!: boolean
  subjectName!: string
  subjectTitle!: string

  handleAnswer(isCorrect: boolean) {
    this.$emit("answer-submitted", {
      questionId: this.qData.id,
      isCorrect,
      questionIndex: this.index,
    });
  }

  goEdit() {
    const userData = localStorage.getItem("user");
    if (!userData) {
      return;
    }

    let user;
    try {
      user = JSON.parse(userData);
    } catch (error) {
      console.error("Ошибка парсинга данных:", error);
      return;
    }

    if (!user || user.role !== "admin") {
      return;
    }

    const routeData = this.$router.resolve({
      name: "edit",
      params: { id: this.qData.id.toString() },
    });

    window.open(routeData.href, "_blank", "noreferrer");
  }
}
export default QuestionComponent;
</script>

<template>
  <div class="question" :class="{ 'disabled-div': showResults, 'question-following': index > 0 }" :id="`question-${index}`" @dblclick="goEdit">
    <div v-if="qData.id_question_type == 1">
      <div class="question-head">
        <span class="question-number">Вопрос № {{ index + 1 }}</span>
        <el-tag v-if="subjectName" class="question-subject-tag" type="info" effect="plain" size="small" :title="subjectTitle">{{ subjectName }}</el-tag>
        <span v-if="showCompetences && qData.competences?.length" class="question-competence-tags">
          <el-tag v-for="c in qData.competences" :key="c.competence_id" type="info" effect="plain" size="small">{{ c.competence_name }}</el-tag>
        </span>
        <span class="text_question">Выберите все правильные варианты из предложенных</span>
      </div>
      <QuestionType1Component :qData="{ content: qData.content, showResults, id: qData.id }" @answer-submitted="handleAnswer" />
    </div>
    <div v-else-if="qData.id_question_type == 2" class="question_type_2">
      <div class="question-head">
        <span class="question-number">Вопрос № {{ index + 1 }}</span>
        <el-tag v-if="subjectName" class="question-subject-tag" type="info" effect="plain" size="small" :title="subjectTitle">{{ subjectName }}</el-tag>
        <span v-if="showCompetences && qData.competences?.length" class="question-competence-tags">
          <el-tag v-for="c in qData.competences" :key="c.competence_id" type="info" effect="plain" size="small">{{ c.competence_name }}</el-tag>
        </span>
        <span class="text_question">Соотнесите термин и его определение</span>
      </div>
      <QuestionType2Component :qData="qData" :showResults="showResults" @answer-submitted="handleAnswer" />
    </div>

    <div v-else-if="qData.id_question_type == 3" class="question_type_3">
      <div class="question-head">
        <span class="question-number">Вопрос № {{ index + 1 }}</span>
        <el-tag v-if="subjectName" class="question-subject-tag" type="info" effect="plain" size="small" :title="subjectTitle">{{ subjectName }}</el-tag>
        <span v-if="showCompetences && qData.competences?.length" class="question-competence-tags">
          <el-tag v-for="c in qData.competences" :key="c.competence_id" type="info" effect="plain" size="small">{{ c.competence_name }}</el-tag>
        </span>
        <span class="text_question question3_text">Расположите в правильной последовательности</span>
      </div>
      <question-type-3-component :qData="qData" :showResults="showResults" @answer-submitted="handleAnswer" />
    </div>

    <div v-else-if="qData.id_question_type == 4" class="question_type_4">
      <div class="question-head">
        <span class="question-number">Вопрос № {{ index + 1 }}</span>
        <el-tag v-if="subjectName" class="question-subject-tag" type="info" effect="plain" size="small" :title="subjectTitle">{{ subjectName }}</el-tag>
        <span v-if="showCompetences && qData.competences?.length" class="question-competence-tags">
          <el-tag v-for="c in qData.competences" :key="c.competence_id" type="info" effect="plain" size="small">{{ c.competence_name }}</el-tag>
        </span>
        <span class="text_question">Напишите правильный вариант ответа</span>
      </div>
      <QuestionType4Component :qData="qData" :showResults="showResults" @answer-submitted="handleAnswer" />
    </div>

    <div v-else-if="qData.id_question_type == 5" class="question_type_5">
      <div class="qustion5">
        <div class="question-head">
          <span class="question-number">Вопрос № {{ index + 1 }}</span>
          <el-tag v-if="subjectName" class="question-subject-tag" type="info" effect="plain" size="small" :title="subjectTitle">{{ subjectName }}</el-tag>
          <span v-if="showCompetences && qData.competences?.length" class="question-competence-tags">
            <el-tag v-for="c in qData.competences" :key="c.competence_id" type="info" effect="plain" size="small">{{ c.competence_name }}</el-tag>
          </span>
          <span class="text_question">Напишите правильный вариант ответа</span>
        </div>
        <QuestionType5Component :qData="qData" :showResults="showResults" @answer-submitted="handleAnswer" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.question {
  margin: 0;
  min-width: 0;
  max-width: 100%;
  user-select: none;
}
.question.question-following {
  padding-top: 56px;
}
.question-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 0 0 14px;
}
.question-number {
  display: inline-flex;
  align-items: center;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--color-heading, currentColor);
  white-space: nowrap;
  user-select: none;
  gap: 9px;
}
.question-number::before {
  content: '';
  display: block;
  flex: 0 0 3px;
  height: 24px;
  border-radius: 2px;
  background: var(--color-text);
  opacity: 0.75;
}
.question-subject-tag.el-tag {
  --el-tag-bg-color: color-mix(in srgb, var(--color-background-mute) 82%, transparent);
  --el-tag-border-color: transparent;
  --el-tag-text-color: var(--color-text);
  font-size: 15px;
  font-weight: 500;
  height: 24px;
  padding: 0 8px;
  max-width: 100%;
}
.question-subject-tag :deep(.el-tag__content) {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: inherit;
  color: inherit;
  line-height: 1.3;
}
.question-competence-tags {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  max-width: 100%;
}
.question-competence-tags :deep(.el-tag) {
  --el-tag-bg-color: transparent;
  --el-tag-border-color: var(--color-border-hover);
  --el-tag-text-color: var(--color-text);
  font-size: 15px;
  font-weight: 500;
  height: 24px;
  padding: 0 7px;
}
.question-competence-tags :deep(.el-tag__content) {
  font-size: inherit;
  color: inherit;
  line-height: 1.3;
}
.text_question {
  margin-left: 10px;
  font-style: italic;
  color: var(--color-text);
}
.disabled-div {
  pointer-events: none;
  opacity: 0.6;
}
@media (min-width: 360px) and (max-width: 720px) {
  .question.question-following {
    padding-top: 40px;
  }
  .question-head {
    gap: 6px;
    margin-bottom: 10px;
  }
  .question-number {
    font-size: 17px;
  }
  .text_question {
    margin-left: 0;
    width: 100%;
    white-space: break-spaces;
  }
}
</style>