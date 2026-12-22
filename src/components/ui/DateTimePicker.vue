<template>
  <div class="datetime-picker">
    <button
      :id="id"
      type="button"
      class="field-input flex items-center justify-between gap-3 text-left"
      :aria-label="ariaLabel"
      :aria-expanded="open"
      aria-haspopup="dialog"
      :disabled="disabled"
      @click="openPanel"
    >
      <span class="truncate tabular-nums">{{ displayText }}</span>
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        class="shrink-0 text-calm-500"
        aria-hidden="true"
      >
        <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
        <path d="M8 3v4M16 3v4M3.5 10h17" />
      </svg>
    </button>

    <Teleport to="body">
      <div
        v-if="open"
        class="fixed inset-0 z-[60] flex items-end justify-center bg-calm-900/50"
        @click.self="closePanel"
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-label="选择日期时间"
          :data-year="viewYear"
          :data-month="viewMonth + 1"
          class="dtp-sheet max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white px-5 pt-3"
        >
          <div class="flex items-center justify-between gap-3">
            <p class="truncate text-[20px] font-semibold tabular-nums text-calm-900">
              {{ formatMoment(draft) }}
            </p>
            <button
              type="button"
              aria-label="关闭"
              class="-mr-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-calm-500 active:bg-calm-100"
              @click="closePanel"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>

          <!-- 快捷日期 -->
          <div class="mt-3 flex flex-wrap gap-2">
            <button
              v-for="preset in presets"
              :key="preset.label"
              type="button"
              class="min-h-[40px] rounded-full px-4 text-[14px] font-medium transition-colors duration-200"
              :class="chipClass(preset.ts)"
              @click="pickDay(preset.ts)"
            >
              {{ preset.label }}
            </button>
          </div>

          <!-- 月历 -->
          <div class="mt-4">
            <div class="flex items-center justify-between px-1">
              <button
                type="button"
                aria-label="上个月"
                class="flex h-11 w-11 items-center justify-center rounded-full text-calm-600 active:bg-calm-100"
                @click="shiftMonth(-1)"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
              <p class="text-[16px] font-semibold text-calm-900">
                {{ viewYear }}年 {{ viewMonth + 1 }}月
              </p>
              <button
                type="button"
                aria-label="下个月"
                class="flex h-11 w-11 items-center justify-center rounded-full text-calm-600 active:bg-calm-100"
                @click="shiftMonth(1)"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            </div>

            <div class="mt-2 grid grid-cols-7 gap-y-1 text-center">
              <span
                v-for="weekday in weekdays"
                :key="weekday"
                class="py-1 text-[12px] text-calm-500"
              >
                {{ weekday }}
              </span>
              <button
                v-for="cell in calendarCells"
                :key="cell.dateKey"
                type="button"
                :data-date="cell.dateKey"
                :aria-label="`选择 ${cell.dateKey}`"
                :aria-pressed="isSelectedDay(cell.dateKey)"
                class="mx-auto flex h-10 w-10 items-center justify-center rounded-full text-[15px] font-medium tabular-nums transition-colors duration-150"
                :class="dayClass(cell)"
                @click="pickDay(cell.ts)"
              >
                {{ cell.day }}
              </button>
            </div>
          </div>

          <!-- 时间 -->
          <div class="mt-4">
            <div class="flex items-center justify-between">
              <p class="text-[14px] font-medium text-calm-700">时间</p>
              <div class="flex gap-1.5">
                <button
                  v-for="hour in quickHours"
                  :key="hour"
                  type="button"
                  class="min-h-[36px] rounded-full px-2.5 text-[13px] font-medium tabular-nums transition-colors"
                  :class="
                    draftHour === hour && draftMinute === 0
                      ? 'bg-primary-600 text-white'
                      : 'bg-calm-50 text-calm-500 hover:bg-primary-50 hover:text-primary-700'
                  "
                  @click="setTime(hour, 0)"
                >
                  {{ pad(hour) }}:00
                </button>
              </div>
            </div>

            <div class="mt-2.5 flex items-center gap-2">
              <label class="relative flex-1">
                <span class="sr-only">小时</span>
                <select
                  id="dtp-hour"
                  :value="draftHour"
                  class="field-input appearance-none py-2.5 pr-9 text-center text-[15px] font-semibold tabular-nums"
                  aria-label="小时"
                  @change="onHourChange"
                >
                  <option v-for="hour in hours" :key="hour" :value="hour">
                    {{ pad(hour) }}
                  </option>
                </select>
                <svg
                  class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-calm-400"
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </label>
              <span class="pb-0.5 text-[18px] font-semibold text-calm-300" aria-hidden="true"
                >:</span
              >
              <label class="relative flex-1">
                <span class="sr-only">分钟</span>
                <select
                  id="dtp-minute"
                  :value="draftMinute"
                  class="field-input appearance-none py-2.5 pr-9 text-center text-[15px] font-semibold tabular-nums"
                  aria-label="分钟"
                  @change="onMinuteChange"
                >
                  <option v-for="minute in minuteOptions" :key="minute" :value="minute">
                    {{ pad(minute) }}
                  </option>
                </select>
                <svg
                  class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-calm-400"
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </label>
            </div>
          </div>

          <div class="mt-5 flex gap-2.5 pb-[calc(env(safe-area-inset-bottom,0px)+20px)]">
            <button type="button" class="btn-secondary flex-1 text-[14px]" @click="closePanel">
              取消
            </button>
            <button type="button" class="btn-primary flex-1 text-[14px]" @click="confirm">
              确定
            </button>
          </div>
        </section>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import {
  addDays,
  dateKeyOf,
  defaultScheduleTimestamp,
  formatClock,
  startOfDay
} from '@/utils/scheduleGroups'

interface DayCell {
  dateKey: string
  day: number
  ts: number
  inMonth: boolean
  isToday: boolean
}

const props = withDefaults(
  defineProps<{
    modelValue: number
    id?: string
    ariaLabel?: string
    disabled?: boolean
  }>(),
  { ariaLabel: '选择日期时间', disabled: false }
)

const emit = defineEmits<{ (e: 'update:modelValue', value: number): void }>()

const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const hours = Array.from({ length: 24 }, (_, i) => i)
const quickHours = [9, 12, 14, 18, 21]
const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

const open = ref(false)
const draft = ref(props.modelValue)
const viewYear = ref(new Date(props.modelValue).getFullYear())
const viewMonth = ref(new Date(props.modelValue).getMonth())

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function safeTs(value: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : defaultScheduleTimestamp()
}

function syncViewToDraft() {
  const d = new Date(draft.value)
  viewYear.value = d.getFullYear()
  viewMonth.value = d.getMonth()
}

const displayText = computed(() => formatMoment(safeTs(props.modelValue)))

function relativeDayLabel(ts: number): string {
  const key = dateKeyOf(ts)
  const todayStart = startOfDay(Date.now())
  if (key === dateKeyOf(todayStart)) return '今天'
  if (key === dateKeyOf(addDays(todayStart, 1))) return '明天'
  if (key === dateKeyOf(addDays(todayStart, -1))) return '昨天'
  const d = new Date(ts)
  const year = d.getFullYear() === new Date().getFullYear() ? '' : `${d.getFullYear()}/`
  return `${year}${d.getMonth() + 1}月${d.getDate()}日`
}

function formatMoment(ts: number): string {
  const relative = relativeDayLabel(ts)
  const weekday = /天$/.test(relative) ? '' : ` ${WEEKDAY_LABELS[new Date(ts).getDay()]}`
  return `${relative}${weekday} ${formatClock(ts)}`
}

const draftHour = computed(() => new Date(draft.value).getHours())
const draftMinute = computed(() => new Date(draft.value).getMinutes())

const minuteOptions = computed(() => {
  const options = new Set<number>()
  for (let m = 0; m < 60; m += 5) options.add(m)
  options.add(draftMinute.value)
  return Array.from(options).sort((a, b) => a - b)
})

const presets = computed(() => {
  const todayStart = startOfDay(Date.now())
  const weekday = (new Date(todayStart).getDay() + 6) % 7 // 周一 = 0
  return [
    { label: '今天', ts: todayStart },
    { label: '明天', ts: addDays(todayStart, 1) },
    { label: '后天', ts: addDays(todayStart, 2) },
    { label: '下周一', ts: addDays(todayStart, 7 - weekday) }
  ]
})

const calendarCells = computed<DayCell[]>(() => {
  const first = new Date(viewYear.value, viewMonth.value, 1)
  const lead = (first.getDay() + 6) % 7
  const daysInMonth = new Date(viewYear.value, viewMonth.value + 1, 0).getDate()
  const total = Math.ceil((lead + daysInMonth) / 7) * 7
  const todayKey = dateKeyOf(Date.now())
  const cells: DayCell[] = []
  for (let i = 0; i < total; i++) {
    const d = new Date(viewYear.value, viewMonth.value, 1 - lead + i)
    cells.push({
      dateKey: dateKeyOf(d.getTime()),
      day: d.getDate(),
      ts: d.getTime(),
      inMonth: d.getMonth() === viewMonth.value,
      isToday: dateKeyOf(d.getTime()) === todayKey
    })
  }
  return cells
})

function isSelectedDay(dateKey: string): boolean {
  return dateKey === dateKeyOf(draft.value)
}

function dayClass(cell: DayCell): string {
  if (isSelectedDay(cell.dateKey)) {
    return 'bg-primary-600 text-white'
  }
  if (!cell.inMonth) return 'text-calm-400'
  if (cell.isToday) return 'font-bold text-primary-700'
  return 'text-calm-900 active:bg-calm-100'
}

function chipClass(ts: number): string {
  return dateKeyOf(ts) === dateKeyOf(draft.value)
    ? 'bg-primary-600 text-white'
    : 'bg-calm-100 text-calm-800'
}

function shiftMonth(delta: number) {
  const next = new Date(viewYear.value, viewMonth.value + delta, 1)
  viewYear.value = next.getFullYear()
  viewMonth.value = next.getMonth()
}

function pickDay(ts: number) {
  const target = new Date(ts)
  const next = new Date(draft.value)
  next.setFullYear(target.getFullYear(), target.getMonth(), target.getDate())
  draft.value = next.getTime()
  syncViewToDraft()
}

function setTime(hour: number, minute: number) {
  const next = new Date(draft.value)
  next.setHours(hour, minute, 0, 0)
  draft.value = next.getTime()
}

function onHourChange(event: Event) {
  setTime(Number((event.target as HTMLSelectElement).value), draftMinute.value)
}

function onMinuteChange(event: Event) {
  setTime(draftHour.value, Number((event.target as HTMLSelectElement).value))
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    event.stopPropagation()
    closePanel()
  }
}

function openPanel() {
  if (props.disabled) return
  draft.value = safeTs(props.modelValue)
  syncViewToDraft()
  open.value = true
  window.addEventListener('keydown', onKeydown)
}

function closePanel() {
  open.value = false
  window.removeEventListener('keydown', onKeydown)
}

function confirm() {
  emit('update:modelValue', draft.value)
  closePanel()
}

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
.dtp-sheet {
  animation: dtp-sheet-in 0.24s cubic-bezier(0.22, 0.61, 0.36, 1) both;
}

@keyframes dtp-sheet-in {
  from {
    opacity: 0;
    transform: translateY(18px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .dtp-sheet {
    animation: none;
  }
}
</style>
