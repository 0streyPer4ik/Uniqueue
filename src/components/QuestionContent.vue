<script setup lang="ts">
import { computed } from 'vue'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { contentParts } from './contentParts'

const props = withDefaults(defineProps<{ text?: string | null; blanks?: boolean; monospace?: boolean }>(), { blanks: false, monospace: false })
const emit = defineEmits<{ (e: 'resize'): void }>()
const parts = computed(() => contentParts(props.text, props.blanks).map(part => ({
  ...part,
  html: part.kind === 'tex' || part.kind === 'displayTex' ? renderMath(part.value, part.kind === 'displayTex') : ''
})))
function renderMath(value: string, displayMode = false): string {
  return katex.renderToString(value, {
    displayMode,
    throwOnError: false,
    output: 'mathml',
    trust: false,
    strict: 'ignore'
  })
}
</script>

<template>
  <span class="question-content" :class="{ 'monospace': monospace }">
    <template v-for="(part, index) in parts" :key="index">
      <slot v-if="part.kind === 'blank'" name="blank" :index="index">{{ part.value }}</slot>
      <img v-else-if="part.kind === 'svg'" :src="part.value" alt="Иллюстрация к заданию" class="question-svg" @load="emit('resize')" @error="emit('resize')" />
      <code v-else-if="part.kind === 'code' || part.kind === 'inlineCode'" :class="{ 'code-block': part.kind === 'code' }">{{ part.value }}</code>
      <!-- Only KaTeX-generated markup is inserted, never raw question HTML. -->
      <span v-else-if="part.html" :class="['formula', { 'formula-block': part.kind === 'displayTex' }]" v-html="part.html"></span>
      <span v-else>{{ part.value }}</span>
    </template>
  </span>
</template>

<style scoped>
.question-content {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  min-width: 0;
  max-width: 100%;
}

.question-svg {
  display: inline-block;
  max-width: 100%;
  height: auto;
  vertical-align: middle;
  background: white;
}

.monospace,
code {
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace;
  tab-size: 4;
}

.code-block {
  display: block;
  white-space: pre;
  overflow-x: auto;
  overflow-wrap: normal;
  word-break: normal;
  padding: 8px;
  margin: 4px 0;
  background: rgba(128, 128, 128, .10);
  border-radius: 4px;
}

.formula {
  font-family: initial;
  white-space: normal;
}

.formula-block {
  display: block;
  max-width: 100%;
  overflow-x: auto;
}
</style>
