<template>
  <section class="pt-5">
    <div class="flex items-center justify-between">
      <h2 class="text-[17px] font-semibold text-calm-900">今日事项</h2>
      <router-link
        to="/items"
        class="-mr-2 inline-flex min-h-[44px] items-center px-2 text-[14px] font-medium text-primary-700"
      >
        全部日程
      </router-link>
    </div>

    <ScheduleGroups :groups="groups" :now="now" @follow-up="askingProjectId = $event" />

    <FollowUpModal v-if="followUpProjectId" :project-id="followUpProjectId" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useItemStore } from '@/stores/useItemStore'
import FollowUpModal from '@/components/items/FollowUpModal.vue'
import ScheduleGroups from '@/components/items/ScheduleGroups.vue'
import { useNow } from '@/composables/useNow'
import { buildSchedule } from '@/utils/scheduleGroups'

const store = useItemStore()
const now = useNow()

const groups = computed(() => {
  const { today, overdue } = buildSchedule(store.items, store.projects, now.value)
  return [
    { key: 'today', entries: today },
    ...(overdue.length > 0 ? [{ key: 'overdue', label: '逾期', entries: overdue }] : [])
  ]
})

// 追问弹窗不可关闭，首页只在刚完成时弹；历史遗留的追问留给事项页，不挡住「先停 60 秒」
const askingProjectId = ref<string | null>(null)
const followUpProjectId = computed(
  () => store.pendingFollowUpProjects.find((p) => p.id === askingProjectId.value)?.id ?? null
)
</script>
