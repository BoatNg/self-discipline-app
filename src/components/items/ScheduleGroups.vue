<template>
  <div>
    <section v-for="group in groups" :key="group.key" class="mb-5">
      <h2
        v-if="group.label"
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
          :pending="isPending(entry.item.id)"
          @complete="handleComplete(entry)"
          @edit="editingItemId = entry.item.id"
          @reschedule="reschedulingItemId = entry.item.id"
        />
      </ul>
      <p v-else class="py-3 text-[16px] text-calm-500">没有安排</p>
    </section>

    <ItemEditSheet v-if="editingItemId" :item-id="editingItemId" @close="editingItemId = null" />
    <RescheduleModal
      v-if="reschedulingItemId"
      :item-id="reschedulingItemId"
      @close="reschedulingItemId = null"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useItemStore } from '@/stores/useItemStore'
import ItemEditSheet from '@/components/items/ItemEditSheet.vue'
import RescheduleModal from '@/components/items/RescheduleModal.vue'
import ScheduleEntryRow from '@/components/items/ScheduleEntryRow.vue'
import type { ScheduleEntry } from '@/utils/scheduleGroups'
import { notifyError, notifyToast } from '@/utils/notify'
import { usePending } from '@/composables/usePending'

/** 按组展示日程事项，自带完成 / 撤销 / 编辑 / 改期；日程页与首页共用 */
defineProps<{
  groups: { key: string; label?: string; entries: ScheduleEntry[] }[]
  now: number
}>()

const emit = defineEmits<{ (e: 'follow-up', projectId: string): void }>()

const store = useItemStore()
const { isPending, run } = usePending()
const editingItemId = ref<string | null>(null)
const reschedulingItemId = ref<string | null>(null)

async function undoComplete(itemId: string) {
  try {
    await store.uncompleteItem(itemId)
    notifyToast('已撤销，事项回到待办', { tone: 'success' })
  } catch (err) {
    notifyError(err, '撤销失败，请稍后重试')
  }
}

async function handleComplete(entry: ScheduleEntry) {
  // 慢网下连点同一个圆圈只发一次；别的行照样能点
  await run(entry.item.id, () => completeEntry(entry))
}

async function completeEntry(entry: ScheduleEntry) {
  try {
    const result = await store.completeItem(entry.item.id)
    // 完成的是项目最后一条未完成下一步时，由所在页面弹 FollowUpModal 追问；
    // 否则给完成提示与撤销
    if (result.needsFollowUp && result.projectId) {
      emit('follow-up', result.projectId)
    } else {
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
