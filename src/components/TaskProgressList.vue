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
        :class="{ 'milestone-card': isMilestone(progress), 'comfort-card': isComfort(progress) }"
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
                <span
                  v-if="progress.phase === 'ENDED'"
                  class="shrink-0 rounded bg-calm-100 px-1.5 py-0.5 text-[10px] font-medium text-calm-500"
                >
                  已结束
                </span>
              </div>
            </div>
          </div>

          <div class="shrink-0 text-right">
            <p
              class="text-[22px] font-semibold leading-none tabular-nums"
              :class="getStreakNumberClass(progress.streakDays)"
            >
              {{ progress.streakDays }}
            </p>
            <p class="mt-1 text-[11px] text-calm-400">天</p>
          </div>
        </div>

        <div
          v-if="isMilestone(progress)"
          class="milestone-banner relative mb-4 mt-3 overflow-hidden rounded-xl border border-primary-100 bg-primary-50/70 px-3.5 py-3"
        >
          <MilestoneGlow align="left" />
          <div class="relative z-10 flex items-center gap-3.5">
            <MilestoneBadge size="lg" />
            <div class="min-w-0">
              <p class="text-[11px] font-medium tracking-[0.16em] text-primary-600">里程碑达成</p>
              <p
                class="mt-0.5 text-[20px] font-semibold leading-tight tracking-tight text-primary-800"
              >
                {{ getTaskOutcomeLabel(progress.outcome) }}
              </p>
            </div>
            <span
              class="ml-auto shrink-0 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-medium text-primary-700"
            >
              共 {{ progress.targetDays }} 天
            </span>
          </div>
        </div>

        <div
          v-if="isComfort(progress)"
          class="comfort-banner relative mb-4 mt-3 overflow-hidden rounded-xl border border-calm-200 bg-calm-50/70 px-3.5 py-3"
        >
          <MilestoneGlow tone="comfort" align="left" :intensity="0.85" />
          <div class="relative z-10 flex items-center gap-3.5">
            <ComfortBadge size="lg" />
            <div class="min-w-0 flex-1">
              <p class="text-[11px] font-medium tracking-[0.14em] text-calm-500">
                {{ getComfortKicker(progress.outcome) }}
              </p>
              <p
                class="mt-0.5 text-[20px] font-semibold leading-tight tracking-tight text-calm-700"
              >
                {{ getTaskOutcomeLabel(progress.outcome) }}
              </p>
              <p class="mt-1 text-[12px] leading-relaxed text-calm-500">
                {{ getComfortLine(progress.outcome) }}
              </p>
            </div>
          </div>
        </div>

        <div class="mt-3">
          <div class="mb-1.5 flex items-center justify-between text-[11px] text-calm-400">
            <span v-if="progress.phase === 'ENDED'">
              已结束 · 共 {{ progress.targetDays }} 天
            </span>
            <span v-else>本次任务共 {{ progress.targetDays }} 天</span>

            <span v-if="progress.phase === 'ENDED'">
              {{ isMilestone(progress) ? '目标达成' : '先到这里' }}
            </span>
            <span v-else-if="progress.streakDays < progress.targetDays">
              还差 {{ progress.targetDays - progress.streakDays }} 天
            </span>
            <span v-else>已完成计划</span>
          </div>
          <div class="h-1 overflow-hidden rounded-full bg-calm-100">
            <div
              class="h-full rounded-full transition-all duration-500"
              :class="getProgressBarClass(progress.streakDays)"
              :style="{ width: getProgressWidth(progress.streakDays, progress.targetDays) }"
            ></div>
          </div>
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import type { TaskProgress } from '@/types'
import {
  getComfortKicker,
  getComfortLine,
  getTaskOutcomeLabel,
  isComfortOutcome,
  isMilestoneOutcome
} from '@/utils/taskStatus'
import MilestoneBadge from './MilestoneBadge.vue'
import MilestoneGlow from './MilestoneGlow.vue'
import ComfortBadge from './ComfortBadge.vue'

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

// 连续天数分档：浅灰 → 中绿 → 深绿；不再用 clay（在 UI 里偏红）
const getStreakNumberClass = (streakDays: number) => {
  if (streakDays >= 30) return 'text-primary-800'
  if (streakDays >= 7) return 'text-primary-700'
  return 'text-calm-900'
}

const getProgressBarClass = (streakDays: number) => {
  if (streakDays >= 30) return 'bg-primary-600'
  if (streakDays >= 7) return 'bg-primary-500'
  return 'bg-calm-400'
}

const isMilestone = (progress: TaskProgress) =>
  progress.phase === 'ENDED' && isMilestoneOutcome(progress.outcome)

const isComfort = (progress: TaskProgress) =>
  progress.phase === 'ENDED' && isComfortOutcome(progress.outcome)

const getProgressWidth = (streakDays: number, targetDays: number) => {
  const percentage = targetDays > 0 ? (streakDays / targetDays) * 100 : 0
  return `${Math.max(0, Math.min(percentage, 100))}%`
}
</script>

<style scoped>
.card {
  @apply bg-white rounded-xl p-4 border border-calm-200;
}

.milestone-card {
  border-color: #b9e1d0;
  background: linear-gradient(180deg, #ffffff 0%, #f4fbf8 100%);
}

.milestone-banner {
  animation: milestone-banner-in 0.5s cubic-bezier(0.22, 1.2, 0.36, 1) both;
}

.comfort-card {
  border-color: #e3e6e4;
  background: linear-gradient(180deg, #ffffff 0%, #f7f9f8 100%);
}

.comfort-banner {
  animation: comfort-banner-in 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes comfort-banner-in {
  from {
    opacity: 0;
    transform: translateY(5px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.milestone-banner::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background: linear-gradient(
    105deg,
    transparent 36%,
    rgba(255, 255, 255, 0.62) 50%,
    transparent 64%
  );
  transform: translateX(-135%);
  animation: milestone-shimmer 5.4s ease-in-out 0.9s infinite;
}

@keyframes milestone-shimmer {
  0%,
  62% {
    transform: translateX(-135%);
  }
  84%,
  100% {
    transform: translateX(135%);
  }
}

@keyframes milestone-banner-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .milestone-banner,
  .milestone-banner::after,
  .comfort-banner {
    animation: none;
  }
}
</style>
