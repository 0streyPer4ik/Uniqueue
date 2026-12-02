<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import axios from 'axios'
import { storeToRefs } from 'pinia'
import { CompetencesStore, SubjectsStore } from '@/stores'
import type { SubjectInterface } from '@/interfaces/QuestionInterface'
const props = defineProps<{ modelValue: number[]; subjectId: number; disabled?: boolean }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: number[]): void; (e: 'ready', value: boolean): void }>()
const subjects = SubjectsStore()
const competences = CompetencesStore()
const { list: catalog, loading, loaded, failed } = storeToRefs(competences)
const load = competences.load
const fallbackLevel = ref<number | null>(null)
const loadingSubject = ref(false)
const subjectError = ref(false)
const storedLevel = computed(() => Number(subjects.list.find(s => Number(s.id) === Number(props.subjectId))?.education_level))
const level = computed(() => [1, 2].includes(storedLevel.value) ? storedLevel.value : fallbackLevel.value)
const options = computed(() => competences.getByLevel(level.value))
const selected = computed(() => options.value.filter(c => props.modelValue.includes(c.competence_id)))
const available = computed(() => loaded.value && !loading.value && !failed.value && !loadingSubject.value && (level.value === 1 || level.value === 2))
const invalidIds = computed(() => available.value ? props.modelValue.filter(id => !options.value.some(c => c.competence_id === id)) : [])
const ready = computed(() => available.value && invalidIds.value.length === 0)
watch(ready, value => emit('ready', value), { immediate: true })
// The main subject store contains only enabled subjects. A disabled subject
// can still be edited, so obtain its level directly if it is absent there.
let subjectSerial = 0
async function loadSubjectLevel() {
  const serial = ++subjectSerial
  fallbackLevel.value = null
  subjectError.value = false
  loadingSubject.value = false
  const id = Number(props.subjectId)
  if ([1, 2].includes(storedLevel.value) || !Number.isSafeInteger(id) || id <= 0) return
  loadingSubject.value = true
  try {
    const { data } = await axios.get<SubjectInterface>(`/subjects/${id}`)
    if (serial !== subjectSerial) return
    const v = Number(data.education_level)
    if (![1, 2].includes(v)) throw new Error('Invalid education level')
    fallbackLevel.value = v
  } catch (e) {
    if (serial === subjectSerial) { subjectError.value = true; console.error(e) }
  } finally { if (serial === subjectSerial) loadingSubject.value = false }
}
watch([() => props.subjectId, storedLevel], loadSubjectLevel, { immediate: true })
function invalidName(id: number) { return catalog.value.find(c => c.competence_id === id)?.competence_name || `ID ${id}` }
function removeInvalid() { emit('update:modelValue', props.modelValue.filter(id => !invalidIds.value.includes(id))) }
onMounted(load)
</script>
<template>
  <div class="competence-picker">
    <div class="competence-tags">
      <strong>Компетенции:</strong>
      <el-tag v-for="c in selected" :key="c.competence_id" size="small" effect="plain">{{ c.competence_name }}</el-tag>
      <el-tag v-for="id in invalidIds" :key="`invalid-${id}`" size="small" type="danger" effect="plain">{{ invalidName(id) }} (другой уровень или неизвестная компетенция)</el-tag>
      <span v-if="!selected.length && !invalidIds.length">—</span>
    </div>
    <el-select :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)"
      multiple filterable clearable collapse-tags collapse-tags-tooltip :loading="loading || loadingSubject"
      :disabled="disabled || !available" placeholder="Выберите компетенции уровня подготовки" style="width: min(100%, 520px)">
      <el-option v-for="c in options" :key="c.competence_id" :value="c.competence_id" :label="c.competence_name" />
    </el-select>
    <el-button v-if="failed" type="danger" link @click="load">Повторить загрузку компетенций</el-button>
    <el-button v-if="subjectError && !failed" type="danger" link @click="loadSubjectLevel">Повторить загрузку предмета</el-button>
    <span v-if="!loading && !loadingSubject && !failed && !subjectError && !available" class="competence-hint">Выберите предмет</span>
    <el-button v-if="invalidIds.length" type="danger" link :disabled="disabled" @click="removeInvalid">Удалить недопустимые связи</el-button>
  </div>
</template>
<style scoped>
.competence-picker { margin: 8px 0 12px; }
.competence-tags { display:flex; flex-wrap:wrap; align-items:center; gap:4px 6px; margin-bottom:5px; }
.competence-hint { margin-left:8px; color:var(--el-text-color-secondary); }
</style>
