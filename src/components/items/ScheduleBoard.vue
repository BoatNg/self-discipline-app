<template>
  <div>
    <p v-if="reminderText" role="status" class="py-2 text-[14px] font-medium text-clay-600">
      {{ reminderText }}
    </p>

    <EmptyState v-if="isEmpty" title="日程是空的" hint="先记一条，再定时间">
      <button type="button" class="btn-secondary" @click="openCapture()">记一条</button>
    </EmptyState>

    <ScheduleGroups v-else :groups="groups" :now="now" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useItemStore } from '@/stores/useItemStore'
import ScheduleGroups from '@/components/items/ScheduleGroups.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useNow } from '@/composables/useNow'
import { openCapture } from '@/utils/capture'
import { buildSchedule, formatMonthDay, getDueReminders } from '@/utils/scheduleGroups'

const store = useItemStore()
const now = useNow()

const schedule = computed(() => buildSchedule(store.items, store.projects, now.value))

const isEmpty = computed(
  () =>
    schedule.value.today.length === 0 &&
    schedule.value.overdue.length === 0 &&
    schedule.value.upcomingDays.length === 0
)

const todayLabel = computed(() => {
  const d = new Date(now.value)
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return `今天 ${formatMonthDay(now.value)} ${weekdays[d.getDay()]}`
})

// 今天永远第一组，逾期紧随其后，再往后按天排
const groups = computed(() => {
  const { today, overdue, upcomingDays } = schedule.value
  return [
    { key: 'today', label: todayLabel.value, entries: today },
    ...(overdue.length > 0 ? [{ key: 'overdue', label: '逾期', entries: overdue }] : []),
    ...upcomingDays.map((day) => ({ key: day.dateKey, label: day.label, entries: day.entries }))
  ]
})

const reminders = computed(() => getDueReminders(store.items, now.value))

const reminderParts = computed(() => {
  const parts: string[] = []
  if (reminders.value.dueWaiting.length > 0) {
    parts.push(`${reminders.value.dueWaiting.length} 项跟进到点`)
  }
  if (reminders.value.dueHardTime.length > 0) {
    parts.push(`${reminders.value.dueHardTime.length} 项到点`)
  }
  return parts
})

const reminderText = computed(() => reminderParts.value.join('，'))
</script>
