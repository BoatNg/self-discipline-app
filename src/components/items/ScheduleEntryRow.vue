<template>
  <li class="flex min-h-[60px] items-center gap-3 py-2">
    <button
      type="button"
      class="tick"
      :aria-label="`完成：${entry.item.content}`"
      :aria-busy="pending"
      :disabled="pending"
      @click="$emit('complete')"
    >
      <svg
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
        <path d="m5 12.5 4.5 4.5L19 7.5" />
      </svg>
    </button>

    <button
      type="button"
      class="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 text-left"
      @click="$emit('edit')"
    >
      <span class="min-w-0 flex-1">
        <span class="block break-words text-[16px] leading-snug text-calm-900">
          {{ entry.item.content }}
        </span>
        <span
          v-if="hasMeta"
          class="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] leading-none"
        >
          <span
            v-if="entry.project"
            class="inline-block max-w-full truncate rounded-md bg-primary-100 px-1.5 py-0.5 text-[11px] font-medium text-primary-800"
          >
            {{ entry.project.title }}
          </span>
          <span v-if="entry.isWaiting" class="text-calm-500">
            等{{ entry.item.waitingFor || '对方' }}
          </span>
          <span v-if="entry.item.isHardTime" class="text-calm-500">硬性时间</span>
        </span>
      </span>
      <span
        class="shrink-0 text-[14px] tabular-nums"
        :class="entry.isOverdue ? 'text-clay-600' : 'text-calm-500'"
      >
        {{ entry.isOverdue ? `逾期 ${entry.overdueDays} 天` : formatClock(entry.dueAt) }}
      </span>
    </button>

    <button
      v-if="canReschedule"
      type="button"
      class="min-h-[44px] shrink-0 rounded-full bg-primary-100 px-4 text-[14px] font-medium text-primary-800 active:bg-primary-200"
      @click="$emit('reschedule')"
    >
      改期
    </button>
  </li>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ScheduleEntry } from '@/utils/scheduleGroups'
import { formatClock } from '@/utils/scheduleGroups'

const props = defineProps<{
  entry: ScheduleEntry
  now: number
  /** 正在保存完成状态 */
  pending?: boolean
}>()

defineEmits<{
  (e: 'complete'): void
  (e: 'edit'): void
  (e: 'reschedule'): void
}>()

// 名称下方的元信息：项目胶囊标签、等谁、是否硬性时间
const hasMeta = computed(() => {
  const { item, project, isWaiting } = props.entry
  return !!project || isWaiting || item.isHardTime
})

// 委派到点（或逾期）时，行内直接给「改期」
const canReschedule = computed(() => {
  return props.entry.isWaiting && (props.entry.isOverdue || props.entry.dueAt <= props.now)
})
</script>
