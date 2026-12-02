import { computed } from 'vue'
import { defineStore } from 'pinia'
import axios from 'axios'
import { SubjectsStore } from './subjects'
import type { QuestionInterface, SubjectInterface } from '@/interfaces/QuestionInterface'

export const QuestionStore = defineStore('question', {
  state: () => ({
    list: [] as QuestionInterface[],
  }),
  getters: {
    getQuestions(state): QuestionInterface[] {
      return state.list
    },

    getQuestion: (state) => {
      return (id: number) => computed(() => {
        return state.list.find(subject => subject.id == id)
      })
    },
  },
  actions: {
    async setQuestions(list: QuestionInterface[]) {
      this.list = list
    },

    addQuestion(question: QuestionInterface) {
      const index = this.list.findIndex(q => Number(q.id) === Number(question.id))
      const affected = new Set([Number(question.id_subject)])
      if (index >= 0) {
        affected.add(Number(this.list[index]!.id_subject))
        this.list.splice(index, 1, question)
      } else this.list.push(question)
      const subjects = SubjectsStore()
      for (const id of affected) {
        if (!subjects.list.some(s => Number(s.id) === id)) continue
        void axios.get<SubjectInterface>(`/subjects/${id}`).then(({ data }) => {
          const subject = subjects.list.find(s => Number(s.id) === id)
          if (subject && Array.isArray(data.competences)) subject.competences = data.competences
        }).catch(error => console.warn('Не удалось обновить компетенции предмета', id, error))
      }
    }
  }
})
