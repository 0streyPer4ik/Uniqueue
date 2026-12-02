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
  <div class="question" :class="{ 'disabled-div': showResults }" :id="`question-${index}`" @dblclick="goEdit">
    <div v-if="qData.id_question_type == 1">
      <span class="text">Вопрос № {{ index + 1 }}</span>
      <span v-if="showCompetences && qData.competences?.length" class="question-competence-tags">
        <el-tag v-for="c in qData.competences" :key="c.competence_id" type="info" effect="plain" size="small">{{ c.competence_name }}</el-tag>
      </span>
      <span class="text_question">Выберите все правильные варианты из предложенных</span>
      <QuestionType1Component :qData="{ content: qData.content, showResults, id: qData.id }" @answer-submitted="handleAnswer" />
    </div>
    <div v-else-if="qData.id_question_type == 2" class="question_type_2">
      <span class="text">Вопрос № {{ index + 1 }}</span>
      <span v-if="showCompetences && qData.competences?.length" class="question-competence-tags">
        <el-tag v-for="c in qData.competences" :key="c.competence_id" type="info" effect="plain" size="small">{{ c.competence_name }}</el-tag>
      </span>
      <span class="text_question">Соотнесите термин и его определение</span>
      <QuestionType2Component :qData="qData" :showResults="showResults" @answer-submitted="handleAnswer" />
    </div>

    <div v-else-if="qData.id_question_type == 3" class="question_type_3">
      <span class="text">Вопрос № {{ index + 1 }}</span>
      <span v-if="showCompetences && qData.competences?.length" class="question-competence-tags">
        <el-tag v-for="c in qData.competences" :key="c.competence_id" type="info" effect="plain" size="small">{{ c.competence_name }}</el-tag>
      </span>
      <span class="text_question question3_text">Расположите в правильной последовательности</span>
      <question-type-3-component :qData="qData" :showResults="showResults" @answer-submitted="handleAnswer" />
    </div>

    <div v-else-if="qData.id_question_type == 4" class="question_type_4">
      <span class="text">Вопрос № {{ index + 1 }}</span>
      <span v-if="showCompetences && qData.competences?.length" class="question-competence-tags">
        <el-tag v-for="c in qData.competences" :key="c.competence_id" type="info" effect="plain" size="small">{{ c.competence_name }}</el-tag>
      </span>
      <span class="text_question">Напишите правильный вариант ответа</span>
      <QuestionType4Component :qData="qData" :showResults="showResults" @answer-submitted="handleAnswer" />
    </div>

    <div v-else-if="qData.id_question_type == 5" class="question_type_5">
      <div class="qustion5">
        <span class="text">Вопрос № {{ index + 1 }}</span>
        <span v-if="showCompetences && qData.competences?.length" class="question-competence-tags">
          <el-tag v-for="c in qData.competences" :key="c.competence_id" type="info" effect="plain" size="small">{{ c.competence_name }}</el-tag>
        </span>
        <span class="text_question">Напишите правильный вариант ответа</span>
        <QuestionType5Component :qData="qData" :showResults="showResults" @answer-submitted="handleAnswer" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.question-competence-tags {
  display: inline-flex;
  flex-wrap: wrap;
  vertical-align: middle;
  align-items: center;
  gap: 4px;
  margin-left: 8px;
  max-width: 100%;
}
.question-competence-tags :deep(.el-tag) {
  --el-tag-bg-color: transparent;
  --el-tag-border-color: var(--color-border, var(--el-border-color));
  --el-tag-text-color: var(--el-text-color-secondary);
  font-size: 11px;
  font-weight: 400;
  height: 18px;
  padding: 0 5px;
}

.text {
  margin-left: 0;
  user-select: none;
}

.question {
  margin: 0 0 33px 0;
  min-width: 0;
  max-width: 100%;
  user-select: none;
}

.text_question {
  padding-left: 20px;
  font-style: italic;
}

.disabled-div {
  pointer-events: none;
  opacity: 0.6;
}

@media (min-width: 360px) and (max-width: 720px) {
  .text_question {
    max-width: 100%;
    white-space: break-spaces;
    margin: 10px 0;
  }

  .text {
    margin: 10px 0;
  }

  .question {
    padding: 0;
  }
}
</style>
