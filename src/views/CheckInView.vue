<template>
  <div class="animate-page-enter flex min-h-[calc(100dvh-150px)] flex-col items-center py-2">
    <div class="my-auto flex w-full max-w-md flex-col gap-5">
      <!-- 任务卡片 -->
      <div class="card relative overflow-hidden p-5">
        <div
          class="pointer-events-none absolute -right-12 -top-14 h-36 w-36 rounded-full"
          :class="taskPhase === 'ACTIVE' ? 'bg-primary-50' : 'bg-calm-50'"
          aria-hidden="true"
        ></div>

        <div class="relative z-10 flex items-start justify-between gap-4">
          <div class="min-w-0">
            <p class="text-[11px] text-calm-400">打卡任务</p>
            <h2 class="mt-1 truncate text-[19px] font-semibold tracking-tight text-calm-900">
              {{ task?.name }}
            </h2>
            <p class="mt-1 text-[12px] text-calm-500">{{ formatDateRange }}</p>
          </div>
          <span
            class="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium"
            :class="statusClass"
          >
            {{ statusText }}
          </span>
        </div>

        <div class="relative z-10 mt-5">
          <div
            v-if="taskPhase === 'ACTIVE' && task?.type === 'DO_WANT'"
            class="flex items-center gap-4"
          >
            <div class="relative h-[76px] w-[76px] shrink-0">
              <svg viewBox="0 0 76 76" class="h-full w-full -rotate-90" aria-hidden="true">
                <circle
                  cx="38"
                  cy="38"
                  r="31"
                  fill="none"
                  class="stroke-calm-100"
                  stroke-width="7"
                />
                <circle
                  cx="38"
                  cy="38"
                  r="31"
                  fill="none"
                  class="stroke-primary-500 transition-all duration-700 ease-out"
                  stroke-width="7"
                  stroke-linecap="round"
                  :stroke-dasharray="ringCircumference"
                  :stroke-dashoffset="ringOffset"
                />
              </svg>
              <div class="absolute inset-0 flex items-center justify-center">
                <span class="text-[19px] font-semibold leading-none tabular-nums text-calm-900">
                  {{ completionPercentage
                  }}<span class="ml-0.5 text-[11px] font-normal text-calm-400">%</span>
                </span>
              </div>
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex items-baseline justify-between gap-2">
                <span class="text-[12px] text-calm-500">已完成</span>
                <span class="text-[14px] font-semibold text-calm-800">
                  {{ completedDays }} / {{ targetDays }} 天
                </span>
              </div>
              <div class="mt-2 flex items-center justify-between text-[12px]">
                <span class="text-calm-500">今日打卡</span>
                <span
                  class="inline-flex items-center gap-1.5 font-medium"
                  :class="todayCheckInStatusClass"
                >
                  <span
                    class="h-1.5 w-1.5 rounded-full"
                    :class="hasCheckedInToday ? 'bg-primary-500' : 'bg-calm-300'"
                  ></span>
                  {{ todayCheckInStatusText }}
                </span>
              </div>
              <p class="mt-2 text-[11px] leading-relaxed text-calm-400">
                {{ hasCheckedInToday ? '今天已经完成，明天继续保持' : '点下方按钮，记下今天的努力' }}
              </p>
            </div>
          </div>

          <div
            v-if="taskPhase === 'ENDED'"
            class="relative overflow-hidden rounded-xl px-4 py-5 text-center"
            :class="
              isMilestoneResult
                ? 'milestone-result border border-primary-100 bg-primary-50/70'
                : isComfortResult
                  ? 'comfort-result border border-calm-200 bg-calm-50/70'
                  : 'bg-calm-50'
            "
          >
            <MilestoneGlow v-if="isMilestoneResult" align="center" />
            <MilestoneGlow
              v-else-if="isComfortResult"
              tone="comfort"
              align="center"
              :intensity="0.85"
            />
            <div class="relative z-10">
              <MilestoneBadge v-if="isMilestoneResult" size="xl" class="mx-auto" />
              <ComfortBadge v-else-if="isComfortResult" size="xl" class="mx-auto" />
              <p
                v-if="isMilestoneResult"
                class="mt-3 text-[11px] font-medium tracking-[0.18em] text-primary-600"
              >
                里程碑达成
              </p>
              <p
                v-else-if="isComfortResult"
                class="mt-3 text-[11px] font-medium tracking-[0.14em] text-calm-500"
              >
                {{ comfortKicker }}
              </p>
              <div
                v-if="isMilestoneResult"
                class="mt-1 text-[22px] font-semibold leading-tight tracking-tight text-primary-800"
              >
                {{ finalStatusText }}
              </div>
              <div
                v-else-if="isComfortResult"
                class="mt-1 text-[20px] font-semibold leading-tight tracking-tight text-calm-700"
              >
                {{ finalStatusText }}
              </div>
              <div v-else class="text-[15px] font-semibold" :class="finalStatusClass">
                {{ finalStatusText }}
              </div>
              <div
                v-if="task?.type === 'DO_WANT'"
                class="mt-2 text-[12px]"
                :class="isMilestoneResult ? 'text-primary-700/80' : 'text-calm-500'"
              >
                任务已结束 · 完成 {{ completedDays }}/{{ targetDays }} 天 ({{ completionPercentage }}%)
              </div>
              <div
                v-else
                class="mt-2 text-[12px]"
                :class="isMilestoneResult ? 'text-primary-700/80' : 'text-calm-500'"
              >
                任务已结束 · 冲动 {{ taskStats?.associationCount || 0 }} 次，抗住
                {{ taskStats?.resistedCount || 0 }} 次
              </div>
              <p v-if="isComfortResult" class="mt-2 text-[12px] leading-relaxed text-calm-500">
                {{ comfortLine }}
              </p>
            </div>
          </div>

          <div
            v-else-if="taskPhase === 'UPCOMING'"
            class="rounded-xl bg-calm-50 px-4 py-4 text-center text-[13px] text-calm-500"
          >
            任务尚未开始
          </div>
        </div>
      </div>

      <!-- 打卡按钮 -->
      <div v-if="taskPhase === 'ACTIVE' && task?.type === 'DO_WANT'">
        <div class="relative">
          <button
            @click="handleCheckIn"
            :disabled="hasCheckedInToday || isCheckingIn"
            class="btn-primary min-h-[52px] w-full text-[16px] transition-all duration-300"
            :class="checkInButtonClass"
          >
            <span
              v-if="isCheckingIn"
              class="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
            ></span>
            {{ isCheckingIn ? '打卡中...' : checkInButtonText }}
          </button>

          <div
            v-if="showCheckInBurst"
            :key="burstKey"
            class="checkin-burst pointer-events-none absolute inset-0 z-20 overflow-visible"
            aria-hidden="true"
          >
            <span class="burst-ring ring-a"></span>
            <span class="burst-ring ring-b"></span>
            <i
              v-for="particle in burstParticles"
              :key="particle.id"
              class="burst-particle"
              :class="particle.kind"
              :style="particle.style"
            ></i>
          </div>
        </div>
        <p
          class="mt-2 text-center text-[12px] transition-colors duration-300"
          :class="hasCheckedInToday ? 'text-primary-700' : 'text-calm-500'"
        >
          {{ checkInButtonSubtext }}
        </p>
      </div>

      <!-- 最近打卡记录 -->
      <div v-if="checkInHistory.length > 0">
        <div class="rounded-2xl border border-calm-200 bg-white p-4">
          <div class="mb-2 flex items-center justify-between">
            <h3 class="text-[14px] font-medium text-calm-800">最近打卡</h3>
            <span class="text-[11px] text-calm-400">共 {{ checkInHistory.length }} 次</span>
          </div>
          <div class="space-y-1">
            <div
              v-for="record in recentCheckIns"
              :key="record.id"
              class="flex items-center justify-between border-b border-calm-100 py-2 last:border-0"
            >
              <div class="flex items-center">
                <div
                  class="mr-2 flex h-6 w-6 items-center justify-center rounded-full"
                  :class="
                    record.isCompleted
                      ? 'bg-primary-100 text-primary-900'
                      : 'bg-calm-100 text-calm-800'
                  "
                >
                  {{ record.isCompleted ? '✓' : '✗' }}
                </div>
                <span class="text-sm text-calm-700">{{ formatRecordDate(record.timestamp) }}</span>
              </div>
              <span class="text-xs text-calm-500">{{ record.isCompleted ? '成功' : '失败' }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import type { Task } from '@/types'
import {
  getComfortKicker,
  getComfortLine,
  getTaskOutcomeLabel,
  isComfortOutcome,
  isMilestoneOutcome
} from '@/utils/taskStatus'
import MilestoneBadge from '@/components/MilestoneBadge.vue'
import MilestoneGlow from '@/components/MilestoneGlow.vue'
import ComfortBadge from '@/components/ComfortBadge.vue'

const route = useRoute()
const store = useUrgeStore()

const taskId = ref<string>(route.params.taskId as string)
const task = ref<Task | undefined>()
const isCheckingIn = ref(false)
const showCheckInBurst = ref(false)
const burstKey = ref(0)
let burstTimer: ReturnType<typeof setTimeout> | null = null

const burstParticles = Array.from({ length: 20 }, (_, i) => {
  const count = 20
  const angle = (360 / count) * i + ((i % 3) - 1) * 7
  const distance = 72 + (i % 5) * 15
  const colors = ['#2f8f73', '#56af93', '#8acbb4', '#d3a184', '#e6c6b0', '#b9e1d0']
  return {
    id: i,
    kind: i % 4 === 0 ? 'is-bar' : '',
    style: {
      '--angle': `${angle}deg`,
      '--distance': `${distance}px`,
      '--delay': `${(i % 4) * 34}ms`,
      '--size': `${i % 3 === 0 ? 7 : i % 3 === 1 ? 5 : 4}px`,
      '--spin': `${(i % 2 === 0 ? 1 : -1) * (120 + (i % 3) * 55)}deg`,
      '--dot-color': colors[i % colors.length]
    }
  }
})

// 获取任务信息
onMounted(() => {
  task.value = store.tasks.find((t) => t.id === taskId.value)
  if (typeof window !== 'undefined') window.scrollTo(0, 0)
})

onBeforeUnmount(() => {
  if (burstTimer) clearTimeout(burstTimer)
})

// 计算属性：任务阶段与结束结果
const taskPhase = computed(() => {
  if (!task.value) return 'ACTIVE'
  return store.getTaskPhase(task.value)
})

const taskOutcome = computed(() => {
  if (!task.value) return null
  return store.getTaskOutcome(task.value)
})

const taskStats = computed(() => {
  if (!task.value) return undefined
  return store.getTaskStats(task.value.id)
})

const isMilestoneResult = computed(() => isMilestoneOutcome(taskOutcome.value))

const isComfortResult = computed(() => isComfortOutcome(taskOutcome.value))

const comfortKicker = computed(() => getComfortKicker(taskOutcome.value))

const comfortLine = computed(() => getComfortLine(taskOutcome.value))

const statusText = computed(() => {
  switch (taskPhase.value) {
    case 'UPCOMING':
      return '未开始'
    case 'ACTIVE':
      return '进行中'
    case 'ENDED':
      return '已结束'
    default:
      return '未知'
  }
})

const statusClass = computed(() => {
  if (taskPhase.value === 'ACTIVE') return 'bg-primary-50 text-primary-700'
  return 'bg-calm-100 text-calm-600'
})

// 计算属性：日期范围
const formatDateRange = computed(() => {
  if (!task.value) return ''

  const startDate = new Date(task.value.startDate)
  const endDate = new Date(task.value.endDate)

  return `${startDate.getMonth() + 1}/${startDate.getDate()} - ${endDate.getMonth() + 1}/${endDate.getDate()}`
})

// 计算属性：打卡相关
const hasCheckedInToday = computed(() => {
  if (!task.value) return false
  return store.hasCheckedInToday(task.value.id)
})

const checkInHistory = computed(() => {
  if (!task.value) return []
  return store.getTaskCheckIns(task.value.id)
})

const recentCheckIns = computed(() => {
  return checkInHistory.value.sort((a, b) => b.timestamp - a.timestamp).slice(0, 5)
})

const currentStreak = computed(() => {
  if (!task.value) return 0
  return store.getTaskStreak(task.value.id)
})

// 计算属性：进度相关
const totalDays = computed(() => {
  if (!task.value) return 0
  return store.getTaskPlanDays(task.value)
})

const targetDays = computed(() => {
  if (!task.value) return totalDays.value
  return store.getTaskTargetDays(task.value)
})

const completedDays = computed(() => {
  if (!task.value) return 0
  return store.getTaskCompletedDays(task.value)
})

const completionPercentage = computed(() => {
  if (targetDays.value === 0) return 0
  return Math.min(100, Math.round((completedDays.value / targetDays.value) * 100))
})

const ringCircumference = 2 * Math.PI * 31
const ringOffset = computed(() => ringCircumference * (1 - completionPercentage.value / 100))

// 计算属性：最终状态（过期后）
const finalStatusText = computed(() => getTaskOutcomeLabel(taskOutcome.value) || '已结束')

const finalStatusClass = computed(() => {
  return taskOutcome.value === 'COMPLETED' ? 'text-primary-700' : 'text-calm-600'
})

// 计算属性：打卡按钮
const todayCheckInStatusText = computed(() => {
  return hasCheckedInToday.value ? '已打卡' : '未打卡'
})

const todayCheckInStatusClass = computed(() => {
  return hasCheckedInToday.value ? 'text-primary-700' : 'text-calm-500'
})

const checkInButtonText = computed(() => {
  return hasCheckedInToday.value ? '今日已打卡' : '立即打卡'
})

const checkInButtonSubtext = computed(() => {
  if (!hasCheckedInToday.value) return '记录今天的努力'
  const days = currentStreak.value
  return days > 0 ? `今天也做到了 · 连续 ${days} 天` : '今天也做到了'
})

const checkInButtonClass = computed(() => {
  if (showCheckInBurst.value) {
    return '!border !border-primary-600 !bg-primary-600 !text-white checkin-button-pop'
  }
  if (hasCheckedInToday.value) {
    return '!border !border-primary-200 !bg-primary-50 !text-primary-700 cursor-default'
  }
  if (isCheckingIn.value) {
    return '!bg-primary-500'
  }
  return ''
})

// 方法：处理打卡
const handleCheckIn = async () => {
  if (!task.value || taskPhase.value !== 'ACTIVE' || hasCheckedInToday.value || isCheckingIn.value) {
    return
  }

  try {
    isCheckingIn.value = true
    await store.checkIn(task.value.id)

    showCheckInBurst.value = false
    burstKey.value += 1
    showCheckInBurst.value = true
    if (burstTimer) clearTimeout(burstTimer)
    burstTimer = setTimeout(() => {
      showCheckInBurst.value = false
    }, 1700)

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(18)
    }
  } catch (error) {
    console.error('打卡失败:', error)
  } finally {
    isCheckingIn.value = false
  }
}

// 方法：格式化日期
const formatRecordDate = (timestamp: number) => {
  const date = new Date(timestamp)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)

  if (date >= today) {
    return `今天 ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
  } else if (date >= yesterday) {
    return `昨天 ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
  } else {
    return `${date.getMonth() + 1}月${date.getDate()}日`
  }
}

</script>

<style scoped>
.checkin-button-pop {
  animation:
    checkin-button-pop 0.62s cubic-bezier(0.22, 1.4, 0.36, 1),
    checkin-button-glow 1.25s ease-out;
}

@keyframes checkin-button-pop {
  0% {
    transform: scale(0.97);
  }
  38% {
    transform: scale(1.035);
  }
  68% {
    transform: scale(0.995);
  }
  100% {
    transform: scale(1);
  }
}

@keyframes checkin-button-glow {
  0% {
    box-shadow: 0 0 0 0 rgba(47, 143, 115, 0.36);
  }
  100% {
    box-shadow: 0 0 0 12px rgba(47, 143, 115, 0);
  }
}

.burst-ring {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 44px;
  height: 44px;
  margin: -22px 0 0 -22px;
  border-radius: 9999px;
  border: 2px solid rgba(47, 143, 115, 0.5);
  opacity: 0;
  animation: checkin-ring 0.9s cubic-bezier(0.16, 0.8, 0.3, 1) forwards;
}

.burst-ring.ring-b {
  --ring-scale: 7.8;
  border-color: rgba(211, 161, 132, 0.5);
  animation-duration: 1.05s;
  animation-delay: 0.07s;
}

@keyframes checkin-ring {
  0% {
    opacity: 0.85;
    transform: scale(0.45);
  }
  70% {
    opacity: 0.3;
  }
  100% {
    opacity: 0;
    transform: scale(var(--ring-scale, 6.4));
  }
}

.burst-particle {
  position: absolute;
  left: 50%;
  top: 50%;
  display: block;
  width: var(--size);
  height: var(--size);
  border-radius: 9999px;
  background: var(--dot-color);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.32);
  opacity: 0;
  transform: translate(-50%, -50%) rotate(var(--angle)) translateY(0) scale(0.4);
  animation: checkin-particle 0.95s cubic-bezier(0.16, 0.75, 0.3, 1) var(--delay) forwards;
}

.burst-particle.is-bar {
  width: calc(var(--size) * 0.55);
  height: calc(var(--size) * 2.2);
  border-radius: 2px;
}

@keyframes checkin-particle {
  0% {
    opacity: 0;
    transform: translate(-50%, -50%) rotate(var(--angle)) translateY(-4px) scale(0.4) rotate(0deg);
  }
  12% {
    opacity: 1;
  }
  65% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(-50%, -50%) rotate(var(--angle))
      translateY(calc(var(--distance) * -1)) scale(1) rotate(var(--spin));
  }
}

.milestone-result {
  animation: milestone-result-in 0.55s cubic-bezier(0.22, 1.2, 0.36, 1) both;
}

.comfort-result {
  animation: comfort-result-in 0.75s cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes comfort-result-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.milestone-result::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background: linear-gradient(
    108deg,
    transparent 34%,
    rgba(255, 255, 255, 0.55) 50%,
    transparent 66%
  );
  transform: translateX(-135%);
  animation: milestone-result-shimmer 6.2s ease-in-out 1.1s infinite;
}

@keyframes milestone-result-shimmer {
  0%,
  64% {
    transform: translateX(-135%);
  }
  86%,
  100% {
    transform: translateX(135%);
  }
}

@keyframes milestone-result-in {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .milestone-result,
  .milestone-result::after,
  .comfort-result,
  .checkin-button-pop,
  .burst-ring,
  .burst-particle {
    animation: none;
  }

  .burst-ring,
  .burst-particle {
    display: none;
  }
}
</style>
