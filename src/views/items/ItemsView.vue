<template>
  <div>
    <router-link
      v-if="store.inboxCount > 0"
      to="/items/inbox"
      class="mb-3 flex min-h-[52px] items-center justify-between gap-3 rounded-xl bg-primary-100 px-4 text-[16px] font-medium text-primary-800 active:bg-primary-200"
    >
      收件箱 {{ store.inboxCount }} 条待处理
      <ChevronRight />
    </router-link>

    <div class="mb-2 flex gap-6" role="tablist" aria-label="事项视图">
      <button
        v-for="tab in TABS"
        :key="tab.value"
        type="button"
        role="tab"
        :aria-selected="view === tab.value"
        class="min-h-[48px] text-[24px] font-semibold transition-colors duration-200"
        :class="view === tab.value ? 'text-calm-900' : 'text-calm-500'"
        @click="setView(tab.value)"
      >
        {{ tab.label }}
      </button>
    </div>

    <ScheduleBoard v-if="view === 'schedule'" />
    <ProjectsBoard v-else />

    <router-link to="/items/someday" class="row-link mt-6 border-y border-calm-200">
      以后再说
      <span class="flex items-center gap-1 tabular-nums text-calm-500">
        {{ store.somedayCount }}
        <ChevronRight />
      </span>
    </router-link>

    <!-- 项目当前 #next 完成后的追问（不可关闭） -->
    <FollowUpModal v-if="followUpProjectId" :project-id="followUpProjectId" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useItemStore } from '@/stores/useItemStore'
import ScheduleBoard from '@/components/items/ScheduleBoard.vue'
import ProjectsBoard from '@/components/items/ProjectsBoard.vue'
import ChevronRight from '@/components/ui/ChevronRight.vue'
import FollowUpModal from '@/components/items/FollowUpModal.vue'

const route = useRoute()
const store = useItemStore()

type ViewName = 'schedule' | 'projects'

const TABS: { value: ViewName; label: string }[] = [
  { value: 'schedule', label: '日程' },
  { value: 'projects', label: '项目' }
]

const view = ref<ViewName>(route.query.view === 'projects' ? 'projects' : 'schedule')

// 深链（如从项目详情返回）带上 ?view=projects 时同步切换；点击切换本身不跳路由
watch(
  () => route.query.view,
  (value) => {
    if (value === 'projects') view.value = 'projects'
    else if (value === 'schedule') view.value = 'schedule'
  }
)

function setView(next: ViewName) {
  view.value = next
}

const followUpProjectId = computed(() => {
  return store.pendingFollowUpProjects[0]?.id ?? null
})
</script>
