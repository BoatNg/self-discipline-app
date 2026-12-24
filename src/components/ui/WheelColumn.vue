<template>
  <div
    ref="listRef"
    class="wheel"
    role="listbox"
    tabindex="0"
    data-sheet-drag-ignore
    :aria-label="label"
    @scroll.passive="onScroll"
    @keydown.up.prevent="step(-1)"
    @keydown.down.prevent="step(1)"
  >
    <button
      v-for="option in options"
      :key="option"
      type="button"
      role="option"
      tabindex="-1"
      :data-value="option"
      :aria-selected="option === modelValue"
      class="wheel-option"
      :class="{ 'is-selected': option === modelValue }"
      @click="select(option)"
    >
      {{ String(option).padStart(2, '0') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

const props = defineProps<{ modelValue: number; options: number[]; label: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()

/** 与样式中的行高一致 */
const ROW_HEIGHT = 44

const listRef = ref<HTMLElement | null>(null)
let settleTimer: ReturnType<typeof setTimeout> | null = null

function cancelSettle() {
  if (settleTimer) clearTimeout(settleTimer)
  settleTimer = null
}

// 滚动停下后，取停在中间的那一项
function onScroll() {
  cancelSettle()
  settleTimer = setTimeout(() => {
    settleTimer = null
    if (!listRef.value) return
    const index = Math.round(listRef.value.scrollTop / ROW_HEIGHT)
    const value = props.options[Math.max(0, Math.min(index, props.options.length - 1))]
    if (value !== props.modelValue) emit('update:modelValue', value)
  }, 90)
}

function alignToValue() {
  if (!listRef.value) return
  const top = props.options.indexOf(props.modelValue) * ROW_HEIGHT
  if (Math.abs(listRef.value.scrollTop - top) > 1) listRef.value.scrollTop = top
}

function select(value: number) {
  cancelSettle()
  if (value !== props.modelValue) emit('update:modelValue', value)
}

function step(offset: number) {
  const next = props.options[props.options.indexOf(props.modelValue) + offset]
  if (next !== undefined) select(next)
}

watch(
  () => [props.modelValue, props.options],
  () => void nextTick(alignToValue)
)

onMounted(alignToValue)
onUnmounted(cancelSettle)
</script>

<style scoped>
.wheel {
  @apply relative flex-1 overflow-y-auto overscroll-contain rounded-xl;
  height: 132px;
  padding: 44px 0;
  scroll-snap-type: y mandatory;
  scrollbar-width: none;
  -webkit-mask: linear-gradient(transparent, #000 34%, #000 66%, transparent);
  mask: linear-gradient(transparent, #000 34%, #000 66%, transparent);
}

.wheel::-webkit-scrollbar {
  display: none;
}

.wheel-option {
  @apply flex w-full items-center justify-center text-[18px] tabular-nums text-calm-500;
  height: 44px;
  scroll-snap-align: center;
}

.wheel-option.is-selected {
  @apply text-[24px] font-semibold text-calm-900;
}
</style>
