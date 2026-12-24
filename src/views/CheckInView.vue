<template>
  <div>
    <WaveHero :peaks="[]" :wave-height="64">
      <div class="flex flex-col items-center pb-6 text-center">
        <h2 class="max-w-full break-words text-[26px] font-semibold leading-snug">
          {{ task?.name }}
        </h2>
        <p class="mt-1 text-[16px] text-primary-200">{{ summary }}</p>

        <!-- 圆环是总进度，中间就是打卡按钮 -->
        <div
          v-if="taskPhase === 'ACTIVE' && task?.type === 'DO_WANT'"
          class="relative mt-8 flex h-[180px] w-[180px] items-center justify-center"
        >
          <svg
            viewBox="0 0 180 180"
            class="absolute inset-0 -rotate-90"
            fill="none"
            stroke-width="6"
            aria-hidden="true"
          >
            <circle cx="90" cy="90" r="84" class="stroke-primary-700" />
            <circle
              cx="90"
              cy="90"
              r="84"
              class="stroke-primary-300 transition-all duration-700 ease-out"
              stroke-linecap="round"
              :stroke-dasharray="ringCircumference"
              :stroke-dashoffset="ringOffset"
            />
          </svg>
          <button
            type="button"
            class="check-in"
            :class="{ 'is-done': hasCheckedInToday, 'checkin-button-pop': showCheckInBurst }"
            :disabled="hasCheckedInToday || isCheckingIn"
            :aria-busy="isCheckingIn"
            @click="handleCheckIn"
          >
            {{ hasCheckedInToday ? '已打卡' : isCheckingIn ? '打卡中' : '打卡' }}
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

        <div v-else-if="taskPhase === 'ENDED'" class="mt-8">
          <MilestoneBadge v-if="isMilestoneResult" size="xl" />
          <ComfortBadge v-else size="xl" />
        </div>

        <p v-if="task && taskPhase !== 'UPCOMING'" class="mt-5 text-[16px] tabular-nums">
          {{ progressText }}
        </p>

        <button
          v-if="canCancelTodayCheckIn"
          type="button"
          class="mt-1 inline-flex min-h-[44px] items-center px-3 text-[13px] text-primary-200 active:text-white"
          @click="cancelSheetOpen = true"
        >
          取消今日打卡
        </button>
      </div>
    </WaveHero>

    <BaseSheet
      :open="cancelSheetOpen"
      label="取消打卡"
      title="取消今天的打卡？"
      @close="cancelSheetOpen = false"
    >
      <p class="text-[14px] leading-relaxed text-calm-500">取消后今天会回到未打卡状态。</p>
      <div class="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          class="btn-secondary"
          :disabled="canceling"
          @click="cancelSheetOpen = false"
        >
          再想想
        </button>
        <button
          type="button"
          class="btn-primary"
          :disabled="canceling"
          :aria-busy="canceling"
          @click="cancelTodayCheckIn"
        >
          {{ canceling ? '取消中...' : '确认取消' }}
        </button>
      </div>
    </BaseSheet>

    <section v-if="recentCheckIns.length > 0" class="pt-3">
      <h3 class="text-[14px] font-medium text-calm-500">最近打卡</h3>
      <ul class="divide-y divide-calm-200">
        <li
          v-for="record in recentCheckIns"
          :key="record.id"
          class="flex min-h-[48px] items-center justify-between text-[16px] tabular-nums text-calm-900"
        >
          {{ formatRecordDate(record.timestamp) }}
          <span v-if="!record.isCompleted" class="text-[14px] text-clay-600">未完成</span>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { notifyError } from '@/utils/notify'
import type { Task } from '@/types'
import { getTaskOutcomeLabel, isMilestoneOutcome } from '@/utils/taskStatus'
import MilestoneBadge from '@/components/MilestoneBadge.vue'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import WaveHero from '@/components/WaveHero.vue'
import ComfortBadge from '@/components/ComfortBadge.vue'
import { generateDateKey } from '@/utils/streakCalculator'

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
  const colors = ['#ffffff', '#56af93', '#8acbb4', '#d3a184', '#e6c6b0', '#b9e1d0']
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
  return [...checkInHistory.value].sort((a, b) => b.timestamp - a.timestamp).slice(0, 5)
})

const cancelSheetOpen = ref(false)
const canceling = ref(false)

// 只有「修」类任务当天成功打卡后可以取消打卡
const canCancelTodayCheckIn = computed(() => {
  return (
    !!task.value &&
    taskPhase.value === 'ACTIVE' &&
    task.value.type === 'DO_WANT' &&
    hasCheckedInToday.value
  )
})

const cancelTodayCheckIn = async () => {
  if (!task.value || canceling.value) return
  const todayKey = generateDateKey(new Date())
  const records = checkInHistory.value.filter(
    (record) => record.isCompleted && record.dateKey === todayKey
  )
  canceling.value = true
  try {
    for (const record of records) {
      await store.deleteCheckInRecord(record.id)
    }
    cancelSheetOpen.value = false
    showCheckInBurst.value = false
  } catch (err) {
    notifyError(err, '取消打卡失败，请稍后重试')
  } finally {
    canceling.value = false
  }
}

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

const ringCircumference = 2 * Math.PI * 84
const ringOffset = computed(() => ringCircumference * (1 - completionPercentage.value / 100))

// 任务名下方的一行：进行中看连续天数，未开始看开始日期，结束看结果
const summary = computed(() => {
  if (!task.value) return '任务不存在或已删除'
  if (taskPhase.value === 'UPCOMING') {
    const start = new Date(task.value.startDate)
    return `${start.getMonth() + 1}月${start.getDate()}日开始`
  }
  if (taskPhase.value === 'ENDED') return getTaskOutcomeLabel(taskOutcome.value) || '已结束'
  return currentStreak.value > 0 ? `连续 ${currentStreak.value} 天` : '今天开始'
})

const progressText = computed(() => {
  if (!task.value) return ''
  if (task.value.type === 'DO_WANT') return `${completedDays.value} / ${targetDays.value} 天`
  const stats = taskStats.value
  return `冲动 ${stats?.associationCount || 0} 次，抗住 ${stats?.resistedCount || 0} 次`
})

// 方法：处理打卡
const handleCheckIn = async () => {
  if (
    !task.value ||
    taskPhase.value !== 'ACTIVE' ||
    hasCheckedInToday.value ||
    isCheckingIn.value
  ) {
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
    notifyError(error, '打卡失败，请稍后重试')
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
.check-in {
  @apply relative flex h-[148px] w-[148px] items-center justify-center rounded-full bg-white
         text-[24px] font-semibold text-primary-800 transition-colors duration-200
         active:bg-primary-100;
}

.check-in.is-done {
  @apply bg-primary-300 text-primary-900;
}

.check-in:focus-visible {
  outline-color: white;
}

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
    transform: translate(-50%, -50%) rotate(var(--angle)) translateY(calc(var(--distance) * -1))
      scale(1) rotate(var(--spin));
  }
}

@media (prefers-reduced-motion: reduce) {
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
