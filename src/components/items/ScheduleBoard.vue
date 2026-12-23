<template>
  <div>
    <p v-if="reminderText" role="status" class="py-2 text-[14px] font-medium text-clay-600">
      {{ reminderText }}
    </p>

    <EmptyState v-if="isEmpty" title="日程是空的" hint="先记一条，再定时间">
      <button type="button" class="btn-secondary" @click="openCapture()">记一条</button>
    </EmptyState>

    <template v-else>
      <section v-for="group in groups" :key="group.key" class="mb-5">
        <h2
          class="text-[14px] font-medium"
          :class="group.key === 'overdue' ? 'text-clay-600' : 'text-calm-500'"
        >
          {{ group.label }}
        </h2>
        <ul v-if="group.entries.length > 0" class="divide-y divide-calm-200">
          <ScheduleEntryRow
            v-for="entry in group.entries"
            :key="entry.item.id"
            :entry="entry"
            :now="now"
            @complete="handleComplete(entry)"
            @edit="editingItemId = entry.item.id"
            @reschedule="reschedulingItemId = entry.item.id"
          />
        </ul>
        <p v-else class="py-3 text-[16px] text-calm-500">没有安排</p>
      </section>
    </template>

    <ItemEditSheet v-if="editingItemId" :item-id="editingItemId" @close="editingItemId = null" />
    <RescheduleModal
      v-if="reschedulingItemId"
      :item-id="reschedulingItemId"
      @close="reschedulingItemId = null"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useItemStore } from '@/stores/useItemStore'
import ScheduleEntryRow from '@/components/items/ScheduleEntryRow.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import ItemEditSheet from '@/components/items/ItemEditSheet.vue'
import RescheduleModal from '@/components/items/RescheduleModal.vue'
import { useNow } from '@/composables/useNow'
import { openCapture } from '@/utils/capture'
import {
  buildSchedule,
  formatMonthDay,
  getDueReminders,
  type ScheduleEntry
} from '@/utils/scheduleGroups'
import { notifyError, notifyToast } from '@/utils/notify'

const store = useItemStore()
const now = useNow()

const editingItemId = ref<string | null>(null)
const reschedulingItemId = ref<string | null>(null)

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

async function undoComplete(itemId: string) {
  try {
    await store.uncompleteItem(itemId)
    notifyToast('已撤销，事项回到待办', { tone: 'success' })
  } catch (err) {
    notifyError(err, '撤销失败，请稍后重试')
  }
}

async function handleComplete(entry: ScheduleEntry) {
  try {
    const result = await store.completeItem(entry.item.id)
    // 若完成的是项目最后一条未完成下一步，pendingFollowUpProjects 会立即变化，
    // 由 ItemsView 中的 FollowUpModal 接管追问；否则给完成提示与撤销
    if (!result.needsFollowUp) {
      notifyToast(`已完成「${entry.item.content}」`, {
        tone: 'success',
        actionLabel: '撤销',
        duration: 6000,
        onAction: () => {
          void undoComplete(entry.item.id)
        }
      })
    }
  } catch (err) {
    notifyError(err, '完成事项失败，请稍后重试')
  }
}
</script>
