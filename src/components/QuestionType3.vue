<script lang="ts">

import QuestionContent from "./QuestionContent.vue"
import { Options, Vue } from "vue-class-component"
import { ArrowUp, ArrowDown } from "@element-plus/icons-vue"

interface AnswerType3 {
  text: string
  correctPosition: number
}

interface QDataContent {
  description?: string
  qDescription?: string[]
  answersType3: AnswerType3[]
}

interface QData {
  id: number
  id_question_type: number
  content: QDataContent
  id_subject: number
}

@Options({
  props: {
    qData: {
      type: Object as () => QData,
      required: true,
    },
    showResults: {
      type: Boolean,
      required: true,
    },
  },
  components: {
    QuestionContent,
    ArrowUp,
    ArrowDown
  },
  emits: ['answer-submitted'],
  watch: {
    'shuffledAnswers': {
      handler: 'checkAnswer',
      deep: true
    }
  }
})

class QuestionType3Component extends Vue {
  qData!: QData
  showResults!: boolean
  isAnimating = false
  movingItems: { index: number, direction: number, state: 'animating' | 'complete' }[] = []
  shuffledAnswers: { text: string, originalIndex: number }[] = []
  hasUserInteracted = false

  created() {
    this.prepareAndShuffleAnswers()
  }

  prepareAndShuffleAnswers() {
    if (!this.qData?.content?.answersType3 || !Array.isArray(this.qData.content.answersType3)) {
      console.error('Invalid answers data', this.qData?.content)
      this.shuffledAnswers = []
      return
    }

    const answers = this.qData.content.answersType3.map(item => ({
      text: item.text,
      originalIndex: item.correctPosition
    }))

    const indices = Array.from({ length: answers.length }, (_, i) => i)

    const allPermutations = this.getAllPermutations(indices)

    const validPermutations = allPermutations.filter(perm =>
      !this.isCorrectOrder(perm)
    )

    if (validPermutations.length === 0) {
      this.shuffledAnswers = [...answers]
      return
    }

    const randomPermIndex = Math.floor(Math.random() * validPermutations.length)
    const selectedPermutation = validPermutations[randomPermIndex]

    this.shuffledAnswers = selectedPermutation.map(index => answers[index])
  }

  getAllPermutations(arr: number[]): number[][] {
    const result: number[][] = []

    const generate = (n: number, arr: number[]) => {
      if (n === 1) {
        result.push([...arr])
        return
      }

      for (let i = 0; i < n; i++) {
        generate(n - 1, arr)

        if (n % 2 === 0) {
          [arr[i], arr[n - 1]] = [arr[n - 1], arr[i]]
        } else {
          [arr[0], arr[n - 1]] = [arr[n - 1], arr[0]]
        }
      }
    }

    generate(arr.length, [...arr])
    return result
  }

  isCorrectOrder(permutation: number[]): boolean {
    return permutation.every((value, index) => value === index)
  }

  async moveItem(index: number, direction: number) {
    if (this.isAnimating) return

    this.hasUserInteracted = true
    const newIndex = index + direction
    if (newIndex < 0 || newIndex >= this.shuffledAnswers.length) return

    this.isAnimating = true
    this.movingItems = [
      { index, direction: direction, state: 'animating' },
      { index: newIndex, direction: -direction, state: 'animating' }
    ]

    setTimeout(() => {
      const newAnswers = [...this.shuffledAnswers];
      [newAnswers[index], newAnswers[newIndex]] = [
        newAnswers[newIndex],
        newAnswers[index],
      ];
      this.shuffledAnswers = newAnswers

      this.movingItems = [
        { index, direction: direction, state: 'complete' },
        { index: newIndex, direction: -direction, state: 'complete' }
      ]

      setTimeout(() => {
        this.movingItems = []
        this.isAnimating = false
      }, 50)
    }, 300)
  }

  checkAnswer() {
    if (!this.hasUserInteracted || this.shuffledAnswers.length === 0) {
      this.$emit('answer-submitted', null)
      return
    }

    const allCorrect = this.shuffledAnswers.every(
      (answer, currentIndex) => answer.originalIndex === currentIndex
    )

    this.$emit('answer-submitted', allCorrect)
  }

}

export default QuestionType3Component
</script>

<template>
  <div class="sequence-question-container">
    <div class="description" v-if="qData.content.description">
      <QuestionContent :text="qData.content.description" />
    </div>
    <el-row v-if="shuffledAnswers.length > 0">
      <el-col :span="24">
        <div class="answers-container">
          <div class="answer-item" v-for="(answer, index) in shuffledAnswers" :key="index" :class="{
            'move-up': movingItems.some(item => item.index === index && item.direction === -1),
            'move-down': movingItems.some(item => item.index === index && item.direction === 1),
            'move-complete': movingItems.some(item => item.index === index && item.state === 'complete')
          }">
            <el-alert type="info" :closable="false" class="alert-content"><template #title><QuestionContent :text="answer.text" /></template></el-alert>
            <div class="answer-buttons">
              <el-button type="primary" size="small" @click="moveItem(index, -1)" :disabled="index === 0 || isAnimating || showResults" circle class="el-button_class">
                <el-icon>
                  <ArrowUp />
                </el-icon>
              </el-button>
              <el-button type="primary" size="small" @click="moveItem(index, 1)" :disabled="index === shuffledAnswers.length - 1 || isAnimating || showResults" circle class="el-button_class">
                <el-icon>
                  <ArrowDown />
                </el-icon>
              </el-button>
            </div>
          </div>
        </div>
      </el-col>
    </el-row>
    <el-alert v-else type="error" title="No answers available" :closable="false" />
  </div>
  <br>
</template>

<style scoped>
.sequence-question-container {
  width: 100%;
  max-width: 1200px;
  min-width: 0;
  margin: 0;
  box-sizing: border-box;
}

.answers-container {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 10px 0 10px 0;
}

.answer-item {
  display: flex;
  align-items: center;
  min-height: 80px;
  transition: transform 0.3s ease;
  position: relative;
}

.answer-item.move-up {
  transform: translateY(-100%);
  z-index: 1;
}

.answer-item.move-down {
  transform: translateY(100%);
  z-index: 1;
}

.answer-item.move-complete {
  transform: translateY(0);
  transition: none;
}

.alert-content {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  align-items: center;
  height: 100%;
}

.answer-buttons {
  position: static;
  flex: 0 0 auto;
  margin-left: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.answer-buttons :deep(.el-button + .el-button) { margin-left: 0; }

.el-button_class {
  width: 30px !important;
  height: 30px !important;
}

.el-icon {
  font-size: 18px !important;
}

@media (min-width: 320px) and (max-width: 768px) {
  .answer-buttons {
    position: static;
    margin-left: 10px;
    flex-direction: row;
  }

  .answers-container {
    margin: 10px 0 0 0;
  }

  .answer-item {
    flex-direction: column;
    align-items: flex-start;
  }

  .alert-content {
    width: 100%;
    margin-bottom: 8px;
  }

  .description {
    font-size: 1em;
    margin: 5px 0;
  }

  .answer-buttons {
    margin-bottom: 15px;
  }

  .answer-buttons {
    margin-left: 0;
  }

}
</style>
