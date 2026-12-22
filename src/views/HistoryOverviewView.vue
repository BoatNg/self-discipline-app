<template>
  <div>
    <WaveHero :peaks="[]" :wave-height="56">
      <RecordCalendar
        :month="month"
        :days="days"
        :selected-key="selectedKey"
        @move="moveMonth"
        @today="goToday"
        @select="selectedKey = $event"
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
            class="flex min-h-[56px] items-center gap-3 py-3"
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
            <p class="min-w-0 flex-1 break-words text-[16px] leading-snug text-calm-900">
              {{ entry.title }}
            </p>
            <span
              v-if="entry.time !== null"
              class="shrink-0 text-[13px] tabular-nums text-calm-500"
            >
              {{ formatClock(entry.time) }}
            </span>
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
import { buildMonthRecords, type DayEntryState } from '@/utils/dayRecords'
import { formatClock } from '@/utils/scheduleGroups'
import { generateDateKey } from '@/utils/streakCalculator'

const STATE_TEXT: Record<DayEntryState, string> = {
  done: '已完成',
  missed: '未完成',
  open: '待完成'
}

const store = useUrgeStore()
const itemStore = useItemStore()

const firstOfMonth = (date: Date, offset = 0) =>
  new Date(date.getFullYear(), date.getMonth() + offset, 1)

const month = ref(firstOfMonth(new Date()))
const selectedKey = ref(generateDateKey(new Date()))

const days = computed(() =>
  buildMonthRecords(month.value, {
    tasks: store.tasks,
    urgeLogs: store.urgeLogs,
    checkInRecords: store.checkInRecords,
    items: itemStore.items
  })
)

const selectedDay = computed(() => days.value.find((day) => day.dateKey === selectedKey.value))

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
  month.value = firstOfMonth(new Date())
  selectedKey.value = generateDateKey(new Date())
}

// 翻到本月选中今天，翻到其他月份选中 1 号，下方列表始终有对应的一天
const moveMonth = (offset: number) => {
  const next = firstOfMonth(month.value, offset)
  if (next.getTime() === firstOfMonth(new Date()).getTime()) {
    goToday()
    return
  }
  month.value = next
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
