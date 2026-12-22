<template>
  <div>
    <!-- 停滞的项目置顶 -->
    <section v-if="index.stalled.length > 0" class="mb-5">
      <h2 class="text-[14px] font-medium text-clay-600">停滞</h2>
      <ul class="divide-y divide-calm-200">
        <li v-for="entry in index.stalled" :key="entry.project.id">
          <button type="button" class="row-link" @click="openProject(entry.project.id)">
            <span class="min-w-0 truncate">{{ entry.project.title }}</span>
            <span class="shrink-0 text-[14px] tabular-nums text-clay-600">
              {{ entry.stalledDays > 0 ? `已停滞 ${entry.stalledDays} 天` : '刚刚停滞' }}
            </span>
          </button>
        </li>
      </ul>
    </section>

    <section v-if="index.active.length > 0" class="mb-5">
      <h2 class="text-[14px] font-medium text-calm-500">推进中</h2>
      <ul class="divide-y divide-calm-200">
        <li v-for="entry in index.active" :key="entry.project.id">
          <button type="button" class="row-link py-3" @click="openProject(entry.project.id)">
            <span class="min-w-0">
              <span class="block truncate">{{ entry.project.title }}</span>
              <span class="mt-0.5 block truncate text-[13px] text-calm-500">
                下一步：{{ entry.nextItem?.content
                }}{{ entry.openCount > 1 ? ` 等 ${entry.openCount} 项` : '' }}
              </span>
            </span>
            <span class="shrink-0 text-[14px] tabular-nums text-calm-500">
              {{ nextItemTimeText(entry.nextItem) }}
            </span>
          </button>
        </li>
      </ul>
    </section>

    <EmptyState
      v-if="index.stalled.length === 0 && index.active.length === 0"
      art="seed"
      :title="store.projects.length === 0 ? '还没有项目' : '没有推进中的项目'"
      hint="两步以上才能完成的事，写清做到什么算完和下一个动作"
    />

    <button type="button" class="btn-secondary w-full" @click="openCreate">新建项目</button>

    <section v-if="index.archived.length > 0" class="mt-6">
      <button
        type="button"
        class="row-link border-t border-calm-200"
        :aria-expanded="archivedOpen"
        @click="archivedOpen = !archivedOpen"
      >
        已归档
        <span class="flex items-center gap-1 tabular-nums text-calm-500">
          {{ index.archived.length }}
          <ChevronRight
            class="transition-transform duration-200"
            :class="archivedOpen ? 'rotate-90' : ''"
          />
        </span>
      </button>
      <ul v-if="archivedOpen" class="divide-y divide-calm-200 border-t border-calm-200">
        <li v-for="project in index.archived" :key="project.id">
          <button type="button" class="row-link" @click="openProject(project.id)">
            <span class="min-w-0 truncate text-calm-600">{{ project.title }}</span>
            <span
              v-if="project.completedAt"
              class="shrink-0 text-[14px] tabular-nums text-calm-500"
            >
              {{ formatMonthDay(project.completedAt) }}
            </span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useItemStore } from '@/stores/useItemStore'
import type { Item } from '@/types'
import ChevronRight from '@/components/ui/ChevronRight.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useNow } from '@/composables/useNow'
import { buildProjectIndex } from '@/utils/projectIndex'
import { formatFullDateTime, formatMonthDay } from '@/utils/scheduleGroups'

const router = useRouter()
const store = useItemStore()
const now = useNow()
const archivedOpen = ref(false)

const index = computed(() => buildProjectIndex(store.projects, store.items, now.value))

function nextItemTimeText(item: Item | null): string {
  if (!item) return ''
  const time = item.status === 'waiting' ? (item.followUpAt ?? item.scheduledAt) : item.scheduledAt
  return time ? formatFullDateTime(time) : ''
}

function openCreate() {
  void router.push('/items/project/create')
}

function openProject(id: string) {
  void router.push(`/items/project/${id}`)
}
</script>
