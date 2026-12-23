<template>
  <div>
    <div class="flex items-center justify-between">
      <h1 class="text-[28px] font-semibold leading-tight tabular-nums">{{ title }}</h1>
      <div class="-mr-2.5 flex items-center">
        <button
          v-if="!isCurrentMonth"
          type="button"
          class="nav-btn px-3 text-[14px]"
          @click="$emit('today')"
        >
          今天
        </button>
        <button type="button" class="nav-btn" aria-label="上个月" @click="$emit('move', -1)">
          <svg v-bind="iconAttrs"><path d="m15 5-7 7 7 7" /></svg>
        </button>
        <button type="button" class="nav-btn" aria-label="下个月" @click="$emit('move', 1)">
          <svg v-bind="iconAttrs"><path d="m9 5 7 7-7 7" /></svg>
        </button>
      </div>
    </div>

    <div class="mt-4 grid grid-cols-7 text-center text-[12px] text-primary-300" aria-hidden="true">
      <span v-for="label in WEEKDAYS" :key="label">{{ label }}</span>
    </div>

    <div
      class="mt-1 grid grid-cols-7"
      @touchstart.passive="onTouchStart"
      @touchend.passive="onTouchEnd"
    >
      <span v-for="n in leadingBlanks" :key="`blank-${n}`"></span>
      <button
        v-for="day in days"
        :key="day.dateKey"
        type="button"
        class="day"
        :class="{ 'is-selected': day.dateKey === selectedKey }"
        :aria-label="describe(day)"
        :aria-pressed="day.dateKey === selectedKey"
        :aria-current="day.isToday ? 'date' : undefined"
        @click="selectDay(day.dateKey)"
      >
        <span
          class="day-face"
          :class="[faceClass(day), { 'is-today': day.isToday }]"
          :style="{ '--ratio': getDayRatio(day) ?? 0 }"
          >{{ day.date.getDate() }}</span
        >
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { getDayRatio, type DayRecord } from '@/utils/dayRecords'

const props = defineProps<{ month: Date; days: DayRecord[]; selectedKey: string }>()

const emit = defineEmits<{ move: [offset: number]; today: []; select: [dateKey: string] }>()

/** 横向滑动翻月：位移要够大，而且明显比纵向多，免得和页面上下滚冲突 */
const SWIPE_DISTANCE = 48
let startX = 0
let startY = 0
let tracking = false
let swiped = false

function onTouchStart(event: TouchEvent) {
  if (event.touches.length !== 1) return
  startX = event.touches[0].clientX
  startY = event.touches[0].clientY
  tracking = true
  swiped = false
}

function onTouchEnd(event: TouchEvent) {
  if (!tracking) return
  tracking = false
  const touch = event.changedTouches[0]
  const dx = touch.clientX - startX
  const dy = touch.clientY - startY
  if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return
  swiped = true
  emit('move', dx < 0 ? 1 : -1)
}

// 滑动结束时浏览器可能仍补一次 click，这里挡掉，避免顺手选中某一天
function selectDay(dateKey: string) {
  if (swiped) {
    swiped = false
    return
  }
  emit('select', dateKey)
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

const iconAttrs = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': 2,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': true
} as const

const isCurrentMonth = computed(() => props.days.some((day) => day.isToday))

const title = computed(() => {
  const month = `${props.month.getMonth() + 1}月`
  return props.month.getFullYear() === new Date().getFullYear()
    ? month
    : `${props.month.getFullYear()}年${month}`
})

// 周一开头，与时间选择器一致
const leadingBlanks = computed(() => (props.month.getDay() + 6) % 7)

// 全部做到：实心；做到一部分或错过：圆环按比例填充；只有未到的安排：小圆点
const faceClass = (day: DayRecord) => {
  if (day.entries.length === 0) return ''
  if (day.done === day.entries.length) return 'is-full'
  if (day.done + day.missed > 0) return 'is-ring'
  return 'is-planned'
}

const describe = (day: DayRecord) => {
  const label = `${day.date.getMonth() + 1}月${day.date.getDate()}日`
  if (day.entries.length === 0) return label
  return `${label}，完成 ${day.done} / ${day.entries.length}`
}
</script>

<style scoped>
.nav-btn {
  @apply flex h-11 min-w-[44px] items-center justify-center rounded-full text-primary-100
         transition-colors duration-200 active:bg-primary-700;
}

.day {
  @apply flex h-12 items-center justify-center;
}

.nav-btn:focus-visible,
.day:focus-visible {
  outline-color: white;
}

.day-face {
  @apply relative flex h-9 w-9 items-center justify-center rounded-full text-[15px] tabular-nums
         text-primary-100;
}

.day-face.is-today {
  @apply font-bold text-white underline decoration-2 underline-offset-4;
}

.day-face.is-full {
  @apply bg-primary-300 font-medium text-primary-900;
}

/* 圆环：用遮罩把锥形渐变裁成 3px 的边 */
.day-face.is-ring::before {
  content: '';
  @apply absolute inset-0 rounded-full;
  background: conic-gradient(
    theme('colors.primary.300') calc(var(--ratio) * 1turn),
    theme('colors.primary.600') 0
  );
  -webkit-mask: radial-gradient(
    closest-side,
    transparent calc(100% - 3.5px),
    #000 calc(100% - 3px)
  );
  mask: radial-gradient(closest-side, transparent calc(100% - 3.5px), #000 calc(100% - 3px));
}

.day-face.is-planned::after {
  content: '';
  @apply absolute -bottom-0.5 h-1 w-1 rounded-full bg-primary-300;
}

.day.is-selected .day-face {
  box-shadow:
    0 0 0 2px theme('colors.primary.800'),
    0 0 0 4px white;
}
</style>
