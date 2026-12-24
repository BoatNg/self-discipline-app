<template>
  <div>
    <WaveHero :peaks="[]" :wave-height="56">
      <RecordCalendar
        :month="month"
        :days="days"
        :selected-key="selectedKey"
        @move="moveMonth"
        @today="goToday"
        @select="selectDay"
      />
    </WaveHero>

    <section v-if="selectedDay" class="pb-10 pt-3">
      <div class="flex min-h-[44px] items-center justify-between gap-3">
        <h2 class="text-[17px] font-semibold text-calm-900">{{ selectedLabel }}</h2>
        <router-link
          v-if="selectedDay.urgeCount > 0"
          to="/history/detail"
          class="flex min-h-[44px] items-center text-[14px] tabular-nums text-primary-700"
        >
          冲动 {{ selectedDay.urgeCount }}，抗住 {{ selectedDay.resistedCount }}
        </router-link>
      </div>

      <EmptyState
        v-if="selectedDay.entries.length === 0"
        :title="selectedDay.isToday ? '今天还没有安排' : '这天没有安排'"
      />

      <section v-for="group in dayGroups" :key="group.key" class="mt-1">
        <h3 class="text-[14px] font-medium text-calm-500">{{ group.label }}</h3>
        <ul class="divide-y divide-calm-200">
          <li
            v-for="entry in group.entries"
            :key="entry.id"
            class="flex min-h-[56px] items-center gap-3 py-2.5"
          >
            <span class="state" :class="`is-${entry.state}`">
              <svg
                v-if="entry.state !== 'open'"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="3"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path
                  :d="entry.state === 'done' ? 'm5 12.5 4.5 4.5L19 7.5' : 'M7 7l10 10M17 7 7 17'"
                />
              </svg>
              <span class="sr-only">{{ STATE_TEXT[entry.state] }}</span>
            </span>
            <div class="min-w-0 flex-1">
              <p class="break-words text-[16px] leading-snug text-calm-900">
                {{ entry.title }}
              </p>
              <p class="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] leading-none">
                <span v-if="entry.time !== null" class="tabular-nums text-calm-500">
                  {{ formatClock(entry.time) }}
                </span>
                <span v-if="entry.time !== null" class="text-calm-300" aria-hidden="true">·</span>
                <span :class="STATE_CLASS[entry.state]">{{ STATE_TEXT[entry.state] }}</span>
              </p>
            </div>

            <template v-if="pending && pending.key === entryKey(entry)">
              <div class="flex shrink-0 items-center">
                <button
                  type="button"
                  class="-ml-1 flex min-h-[44px] items-center px-1.5 text-[13px] text-calm-500 disabled:opacity-45"
                  :aria-label="`${ACTION_LABELS[pending.action].cancelLabel}：${entry.title}`"
                  :disabled="workingId === entry.id"
                  @click="cancelConfirm"
                >
                  取消
                </button>
                <button
                  type="button"
                  class="flex min-h-[44px] items-center px-1.5 text-[13px] font-medium text-clay-600 disabled:opacity-45"
                  :aria-label="`${ACTION_LABELS[pending.action].confirmLabel}：${entry.title}`"
                  :disabled="workingId === entry.id"
                  :aria-busy="workingId === entry.id"
                  @click="confirmAction(entry)"
                >
                  确认
                </button>
              </div>
            </template>

            <div v-else class="flex shrink-0 items-center">
              <button
                v-if="entry.kind === 'item' && entry.state === 'done' && !isPastSelectedDay"
                type="button"
                class="flex min-h-[44px] items-center px-1.5 text-[13px] text-primary-700"
                :aria-label="`取消完成：${entry.title}`"
                @click="startConfirm(entry, 'uncomplete')"
              >
                取消完成
              </button>
              <button
                v-if="isCancelableCheckIn(entry)"
                type="button"
                class="flex min-h-[44px] items-center px-1.5 text-[13px] text-primary-700"
                :aria-label="`取消打卡：${entry.title}`"
                @click="startConfirm(entry, 'cancelCheckin')"
              >
                取消打卡
              </button>
              <button
                v-if="entry.kind === 'item'"
                type="button"
                class="-mr-2 flex min-h-[44px] items-center px-2 text-[13px] text-calm-400 active:text-clay-600"
                :aria-label="`删除事项：${entry.title}`"
                @click="startConfirm(entry, 'delete')"
              >
                删除
              </button>
            </div>
          </li>
        </ul>
      </section>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import RecordCalendar from '@/components/RecordCalendar.vue'
import WaveHero from '@/components/WaveHero.vue'
import { useItemStore } from '@/stores/useItemStore'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { buildMonthRecords, type DayEntry, type DayEntryState } from '@/utils/dayRecords'
import { formatClock } from '@/utils/scheduleGroups'
import { generateDateKey } from '@/utils/streakCalculator'
import { notifyError } from '@/utils/notify'

const STATE_TEXT: Record<DayEntryState, string> = {
  done: '已完成',
  missed: '未完成',
  open: '待完成'
}

const STATE_CLASS: Record<DayEntryState, string> = {
  done: 'font-medium text-primary-700',
  missed: 'text-clay-600',
  open: 'text-calm-500'
}

type ConfirmAction = 'delete' | 'uncomplete' | 'cancelCheckin'

interface PendingConfirm {
  key: string
  action: ConfirmAction
  title: string
}

const ACTION_LABELS: Record<ConfirmAction, { confirmLabel: string; cancelLabel: string }> = {
  delete: { confirmLabel: '确认删除', cancelLabel: '取消删除' },
  uncomplete: { confirmLabel: '确认取消完成', cancelLabel: '保留完成' },
  cancelCheckin: { confirmLabel: '确认取消打卡', cancelLabel: '保留打卡' }
}

const store = useUrgeStore()
const itemStore = useItemStore()

const firstOfMonth = (date: Date, offset = 0) =>
  new Date(date.getFullYear(), date.getMonth() + offset, 1)

const month = ref(firstOfMonth(new Date()))
const selectedKey = ref(generateDateKey(new Date()))
const pending = ref<PendingConfirm | null>(null)
const workingId = ref<string | null>(null)

const days = computed(() =>
  buildMonthRecords(month.value, {
    tasks: store.tasks,
    urgeLogs: store.urgeLogs,
    checkInRecords: store.checkInRecords,
    items: itemStore.items
  })
)

const selectedDay = computed(() => days.value.find((day) => day.dateKey === selectedKey.value))

// 过去日期的事项已完成即定格为历史，不允许再取消完成（今天仍可撤销）
const isPastSelectedDay = computed(() => selectedKey.value < generateDateKey(new Date()))

const selectedLabel = computed(() => {
  const date = selectedDay.value?.date
  if (!date) return ''
  const weekday = date.toLocaleDateString('zh-CN', { weekday: 'short' })
  return `${date.getMonth() + 1}月${date.getDate()}日 ${weekday}`
})

// 任务和事项分开列，免得事项被任务挤到看不见
const dayGroups = computed(() =>
  (
    [
      { key: 'task', label: '任务' },
      { key: 'item', label: '事项' }
    ] as const
  )
    .map((group) => ({
      ...group,
      entries: selectedDay.value?.entries.filter((entry) => entry.kind === group.key) ?? []
    }))
    .filter((group) => group.entries.length > 0)
)

const goToday = () => {
  pending.value = null
  month.value = firstOfMonth(new Date())
  selectedKey.value = generateDateKey(new Date())
}

const entryKey = (entry: DayEntry) => `${entry.kind}:${entry.id}`

// 记录页只展示状态，同时提供撤销入口：今天的事项可取消完成，事项可删除，打卡任务可取消打卡
// 所有改动都需行内二次确认，避免误触；过去日期不允许取消完成
const startConfirm = (entry: DayEntry, action: ConfirmAction) => {
  if (action === 'uncomplete' && isPastSelectedDay.value) return
  pending.value = {
    key: entryKey(entry),
    action,
    title: entry.title
  }
}

const cancelConfirm = () => {
  if (workingId.value) return
  pending.value = null
}

const selectDay = (key: string) => {
  pending.value = null
  selectedKey.value = key
}

/** DO_WANT 任务在当天有成功打卡记录时才允许取消打卡（克类任务由冲动记录推导，不可手动取消） */
const isCancelableCheckIn = (entry: DayEntry): boolean => {
  if (entry.kind !== 'task' || entry.state !== 'done') return false
  const task = store.tasks.find((item) => item.id === entry.id)
  if (!task || task.type !== 'DO_WANT') return false
  return store.checkInRecords.some(
    (record) =>
      record.taskId === entry.id &&
      record.isCompleted &&
      generateDateKey(new Date(record.timestamp)) === selectedKey.value
  )
}

const confirmAction = async (entry: DayEntry) => {
  const current = pending.value
  if (!current || current.key !== entryKey(entry) || workingId.value) return
  if (current.action === 'uncomplete' && isPastSelectedDay.value) {
    pending.value = null
    return
  }
  workingId.value = entry.id
  try {
    if (current.action === 'delete') {
      await itemStore.dropItem(entry.id)
    } else if (current.action === 'uncomplete') {
      await itemStore.uncompleteItem(entry.id)
    } else {
      const records = store.checkInRecords.filter(
        (record) =>
          record.taskId === entry.id &&
          record.isCompleted &&
          generateDateKey(new Date(record.timestamp)) === selectedKey.value
      )
      for (const record of records) {
        await store.deleteCheckInRecord(record.id)
      }
    }
    pending.value = null
  } catch (err) {
    const fallback =
      current.action === 'delete'
        ? '删除事项失败，请稍后重试'
        : current.action === 'uncomplete'
          ? '取消完成失败，请稍后重试'
          : '取消打卡失败，请稍后重试'
    notifyError(err, fallback)
  } finally {
    workingId.value = null
  }
}

// 翻到本月选中今天，翻到其他月份选中 1 号，下方列表始终有对应的一天
const moveMonth = (offset: number) => {
  const next = firstOfMonth(month.value, offset)
  if (next.getTime() === firstOfMonth(new Date()).getTime()) {
    goToday()
    return
  }
  month.value = next
  pending.value = null
  selectedKey.value = generateDateKey(next)
}
</script>

<style scoped>
.state {
  @apply flex h-6 w-6 shrink-0 items-center justify-center rounded-full;
}

.state.is-done {
  @apply bg-primary-600 text-white;
}

.state.is-missed {
  @apply bg-clay-100 text-clay-600;
}

.state.is-open {
  @apply border-2 border-calm-300;
}
</style>
