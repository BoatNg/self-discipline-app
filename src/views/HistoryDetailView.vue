<template>
  <div>
    <div class="mb-2 flex gap-6" role="tablist" aria-label="记录类型">
      <button
        v-for="tab in TABS"
        :key="tab.value"
        type="button"
        role="tab"
        :aria-selected="activeTab === tab.value"
        class="min-h-[48px] text-[24px] font-semibold transition-colors duration-200"
        :class="activeTab === tab.value ? 'text-calm-900' : 'text-calm-500'"
        @click="activeTab = tab.value"
      >
        {{ tab.label }}
      </button>
    </div>

    <EmptyState
      v-if="groups.length === 0"
      :title="activeTab === 'urge' ? '还没有冲动记录' : '还没有打卡记录'"
    />

    <section v-for="group in groups" :key="group.label" class="mb-5">
      <h2 class="text-[14px] font-medium text-calm-500">{{ group.label }}</h2>
      <ul class="divide-y divide-calm-200">
        <li
          v-for="row in group.rows"
          :key="row.id"
          class="flex min-h-[60px] items-center gap-3 py-2"
        >
          <span class="w-12 shrink-0 text-[14px] tabular-nums text-calm-500">
            {{ formatClock(row.timestamp) }}
          </span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-[16px] text-calm-900">{{ row.title }}</p>
            <p v-if="row.note" class="truncate text-[13px] text-calm-500">{{ row.note }}</p>
          </div>
          <span
            class="shrink-0 text-[14px]"
            :class="row.good ? 'font-medium text-primary-700' : 'text-calm-500'"
          >
            {{ row.result }}
          </span>
          <button
            v-if="activeTab === 'urge'"
            type="button"
            aria-label="删除记录"
            :aria-busy="isPending(row.id)"
            :disabled="isPending(row.id)"
            class="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-calm-500 active:bg-calm-100"
            @click="deleteUrgeLog(row.id)"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { notifyError } from '@/utils/notify'
import { usePending } from '@/composables/usePending'
import { formatClock } from '@/utils/scheduleGroups'
import type { InterventionType, Outcome } from '@/types'

type TabName = 'urge' | 'checkin'

interface Row {
  id: string
  timestamp: number
  title: string
  note: string
  result: string
  good: boolean
}

const TABS: { value: TabName; label: string }[] = [
  { value: 'urge', label: '冲动' },
  { value: 'checkin', label: '打卡' }
]

const INTERVENTION_TEXT: Record<InterventionType, string> = {
  TIMER: '等待',
  BREATHE: '呼吸',
  DUMP: '倾诉',
  EMOTION: '说出情绪'
}

const store = useUrgeStore()
const activeTab = ref<TabName>('urge')

const getTaskName = (taskId: string | undefined) => {
  if (!taskId) return ''
  return store.tasks.find((t) => t.id === taskId)?.name ?? '已删除的任务'
}

const getOutcomeText = (isCompleted: boolean, outcome: Outcome) => {
  if (!isCompleted) return '未完成'
  if (outcome === 'resisted') return '扛住了'
  if (outcome === 'relapsed') return '没扛住'
  return '未记录'
}

const rows = computed<Row[]>(() => {
  const list: Row[] =
    activeTab.value === 'urge'
      ? store.urgeLogs.map((log) => ({
          id: log.id,
          timestamp: log.timestamp,
          title: log.assignedIntervention ? INTERVENTION_TEXT[log.assignedIntervention] : '冲动',
          note: [
            getTaskName(log.taskId),
            log.cognitiveTag || log.emotionTag?.split('|').join('、') || log.triggerReason
          ]
            .filter(Boolean)
            .join('，'),
          result: getOutcomeText(log.isCompleted, log.outcome),
          good: log.isCompleted && log.outcome === 'resisted'
        }))
      : store.checkInRecords.map((record) => ({
          id: record.id,
          timestamp: record.timestamp,
          title: getTaskName(record.taskId),
          note: '',
          result: record.isCompleted ? '已打卡' : '未完成',
          good: record.isCompleted
        }))
  return list.sort((a, b) => b.timestamp - a.timestamp)
})

const formatDay = (timestamp: number) => {
  const date = new Date(timestamp)
  const now = new Date()
  const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const ago = Math.round((dayOf(now) - dayOf(date)) / (24 * 60 * 60 * 1000))
  if (ago === 0) return '今天'
  if (ago === 1) return '昨天'
  const year = date.getFullYear() === now.getFullYear() ? '' : `${date.getFullYear()}年`
  return `${year}${date.getMonth() + 1}月${date.getDate()}日`
}

const groups = computed(() => {
  const result: { label: string; rows: Row[] }[] = []
  for (const row of rows.value) {
    const label = formatDay(row.timestamp)
    const last = result[result.length - 1]
    if (last?.label === label) last.rows.push(row)
    else result.push({ label, rows: [row] })
  }
  return result
})

const { isPending, run } = usePending()

const deleteUrgeLog = async (id: string) => {
  await run(id, async () => {
    try {
      await store.deleteUrgeLog(id)
    } catch (err) {
      notifyError(err, '删除记录失败，请稍后重试')
    }
  })
}
</script>
