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
      <Transition name="sheet" :duration="transitionDuration">
        <div v-if="open" class="sheet-root fixed inset-0 z-[60]">
          <div class="sheet-mask fixed inset-0 bg-calm-900/50" aria-hidden="true"></div>
          <div
            class="fixed inset-x-0 bottom-0 top-[var(--vv-top,0px)] flex h-[var(--vv-height,100dvh)] items-end justify-center"
            @click.self="open && closePanel()"
          >
            <section
              ref="panelRef"
              :style="sheetStyle"
              @touchstart.passive="onTouchStart"
              @touchmove="onTouchMove"
              @touchend="onTouchEnd"
              @touchcancel="onTouchEnd"
              role="dialog"
              aria-modal="true"
              aria-label="选择日期时间"
              :data-year="viewYear"
              :data-month="viewMonth + 1"
              class="dtp-sheet sheet-motion-panel max-h-[92vh] w-full touch-pan-y max-w-2xl overflow-y-auto rounded-t-2xl bg-white px-5 pt-3"
            >
              <SheetGrabber />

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

              <!-- 时间：中间高亮的一行就是选中的时刻 -->
              <div v-if="!dateOnly" class="mt-4">
                <div class="relative flex items-center">
                  <div
                    class="pointer-events-none absolute inset-x-0 top-1/2 h-11 -translate-y-1/2 rounded-xl bg-primary-50"
                    aria-hidden="true"
                  ></div>
                  <WheelColumn
                    id="dtp-hour"
                    label="小时"
                    :model-value="draftHour"
                    :options="hours"
                    @update:model-value="setTime($event, draftMinute)"
                  />
                  <span class="relative text-[22px] font-semibold text-calm-900" aria-hidden="true">
                    :
                  </span>
                  <WheelColumn
                    id="dtp-minute"
                    label="分钟"
                    :model-value="draftMinute"
                    :options="minuteOptions"
                    @update:model-value="setTime(draftHour, $event)"
                  />
                </div>
                <div class="mt-2 grid grid-cols-5 gap-1.5">
                  <button
                    v-for="hour in quickHours"
                    :key="hour"
                    type="button"
                    class="min-h-[40px] rounded-full text-[14px] tabular-nums transition-colors duration-200"
                    :class="
                      draftHour === hour && draftMinute === 0
                        ? 'bg-primary-600 text-white'
                        : 'bg-calm-100 text-calm-800'
                    "
                    @click="setTime(hour, 0)"
                  >
                    {{ pad(hour) }}:00
                  </button>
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
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import SheetGrabber from '@/components/ui/SheetGrabber.vue'
import WheelColumn from '@/components/ui/WheelColumn.vue'
import { getSheetTransitionDuration, useBottomSheet } from '@/composables/useBottomSheet'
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
    /** 只选日期：隐藏时刻，结果取当天 0 点 */
    dateOnly?: boolean
  }>(),
  { ariaLabel: '选择日期时间', disabled: false, dateOnly: false }
)

const emit = defineEmits<{ (e: 'update:modelValue', value: number): void }>()

const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const hours = Array.from({ length: 24 }, (_, i) => i)
const quickHours = [9, 12, 14, 18, 21]
const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

const open = ref(false)
const { panelRef, sheetStyle, onTouchStart, onTouchMove, onTouchEnd } = useBottomSheet(
  closePanel,
  open
)
const transitionDuration = getSheetTransitionDuration()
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
  const year = d.getFullYear() === new Date().getFullYear() ? '' : `${d.getFullYear()}年`
  return `${year}${d.getMonth() + 1}月${d.getDate()}日`
}

function formatMoment(ts: number): string {
  const relative = relativeDayLabel(ts)
  const weekday = /天$/.test(relative) ? '' : ` ${WEEKDAY_LABELS[new Date(ts).getDay()]}`
  return props.dateOnly ? `${relative}${weekday}` : `${relative}${weekday} ${formatClock(ts)}`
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

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    event.stopPropagation()
    closePanel()
  }
}

function openPanel() {
  // 先收起输入法，避免键盘盖住时间面板
  ;(document.activeElement as HTMLElement | null)?.blur?.()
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
  emit('update:modelValue', props.dateOnly ? startOfDay(draft.value) : draft.value)
  closePanel()
}

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>
