<template>
  <div class="task-progress-list">
    <div class="mb-3 flex items-baseline justify-between">
      <h2 class="section-title">连续进度</h2>
    </div>

    <div
      v-if="taskProgresses.length === 0"
      class="rounded-xl border border-dashed border-calm-300 bg-calm-50/40 px-5 py-10 text-center"
    >
      <p class="text-[14px] text-calm-600">还没有活跃的任务</p>
    </div>

    <ul v-else class="space-y-3">
      <li
        v-for="progress in taskProgresses"
        :key="progress.taskId"
        class="card card-hover cursor-pointer p-4"
        @click="$emit('task-click', progress.taskId)"
      >
        <div class="flex items-center justify-between gap-4">
          <div class="flex min-w-0 flex-1 items-center gap-3">
            <!-- 任务类型图标 -->
            <span
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
              :class="
                progress.taskType === 'DONT_WANT'
                  ? 'bg-clay-50 text-clay-500'
                  : 'bg-primary-50 text-primary-600'
              "
            >
              <svg
                v-if="progress.taskType === 'DONT_WANT'"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M5.6 5.6l12.8 12.8" />
              </svg>
              <svg
                v-else
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="m8 12 3 3 5-6" />
              </svg>
            </span>

            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <p class="truncate text-[15px] font-medium text-calm-900" :title="progress.taskName">
                  {{ progress.taskName }}
                </p>
                <span
                  class="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                  :class="
                    progress.taskType === 'DONT_WANT'
                      ? 'bg-clay-50 text-clay-600'
                      : 'bg-primary-50 text-primary-700'
                  "
                >
                  {{ getTaskTypeLabel(progress.taskType) }}
                </span>
              </div>
            </div>
          </div>

          <div class="shrink-0 text-right">
            <p class="text-[22px] font-semibold leading-none tabular-nums" :class="getStreakNumberClass(progress.streakDays)">
              {{ progress.streakDays }}
            </p>
            <p class="mt-1 text-[11px] text-calm-400">天</p>
          </div>
        </div>

        <div class="mt-3">
          <div class="mb-1.5 flex items-center justify-between text-[11px] text-calm-400">
            <span>{{ getStageLabel(progress.streakDays) }}</span>
            <span v-if="getStageRemaining(progress.streakDays) > 0">
              还差 {{ getStageRemaining(progress.streakDays) }} 天
            </span>
          </div>
          <div class="h-1 overflow-hidden rounded-full bg-calm-100">
            <div
              class="h-full rounded-full transition-all duration-500"
              :class="getProgressBarClass(progress.streakDays)"
              :style="{ width: getProgressWidth(progress.streakDays) }"
            ></div>
          </div>
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import type { TaskProgress } from '@/types'

interface Props {
  taskProgresses: TaskProgress[]
}

defineProps<Props>()

defineEmits<{
  'task-click': [taskId: string]
}>()

const getTaskTypeLabel = (type: string) => {
  return type === 'DONT_WANT' ? '克' : '修'
}

const getStreakNumberClass = (streakDays: number) => {
  if (streakDays >= 30) return 'text-clay-600'
  if (streakDays >= 7) return 'text-primary-700'
  return 'text-calm-900'
}

const getProgressBarClass = (streakDays: number) => {
  if (streakDays >= 30) return 'bg-clay-500'
  if (streakDays >= 7) return 'bg-primary-500'
  return 'bg-calm-400'
}

// 里程碑：每达到一个节点，进度条重新走满一次
const STAGES = [7, 30, 100]

const getStage = (streakDays: number) => {
  const days = Math.max(0, streakDays)
  if (days <= STAGES[0]) return { floor: 0, target: STAGES[0] }
  if (days <= STAGES[1]) return { floor: STAGES[0], target: STAGES[1] }
  if (days <= STAGES[2]) return { floor: STAGES[1], target: STAGES[2] }
  return null
}

const getProgressWidth = (streakDays: number) => {
  const stage = getStage(streakDays)
  if (!stage) return '100%'
  const percentage = ((streakDays - stage.floor) / (stage.target - stage.floor)) * 100
  return `${Math.max(0, Math.min(percentage, 100))}%`
}

const getStageLabel = (streakDays: number) => {
  if (streakDays > 100) return '已过 100 天'
  if (STAGES.includes(streakDays)) return `已达成 ${streakDays} 天`
  const stage = getStage(streakDays)
  return stage ? `下一目标 ${stage.target} 天` : '已过 100 天'
}

const getStageRemaining = (streakDays: number) => {
  const stage = getStage(streakDays)
  return stage ? Math.max(0, stage.target - streakDays) : 0
}
</script>

<style scoped>
.card {
  @apply bg-white rounded-xl p-4 border border-calm-200;
}
</style>
