<template>
  <div class="animate-page-enter flex flex-col items-center min-h-[calc(100vh-120px)] pt-2">
    <!-- 任务状态信息 -->
    <div class="w-full max-w-md mb-5">
      <div class="card">
        <div class="flex items-start justify-between gap-4">
          <div class="min-w-0">
            <h2 class="text-[17px] font-semibold tracking-tight text-calm-900">{{ task?.name }}</h2>
            <p class="mt-0.5 text-[12px] text-calm-500">{{ formatDateRange }}</p>
          </div>
          <span
            class="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium"
            :class="statusClass"
          >
            {{ statusText }}
          </span>
        </div>

        <!-- 进度信息 -->
        <div class="mt-4 space-y-3">
          <div v-if="taskPhase === 'ACTIVE'">
            <div class="flex justify-between text-sm text-calm-600 mb-1">
              <span>今日打卡状态</span>
              <span :class="todayCheckInStatusClass">{{ todayCheckInStatusText }}</span>
            </div>
            <div class="w-full bg-calm-100 rounded-full h-2">
              <div
                class="bg-primary-600 h-2 rounded-full"
                :style="{ width: completionPercentage + '%' }"
              ></div>
            </div>
            <div class="flex justify-between text-xs text-calm-500 mt-1">
              <span>完成 {{ completedDays }}/{{ targetDays }} 天</span>
              <span>{{ completionPercentage }}%</span>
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
              <p
                v-if="isComfortResult"
                class="mt-2 text-[12px] leading-relaxed text-calm-500"
              >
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
    </div>

    <!-- 打卡按钮 -->
    <div v-if="taskPhase === 'ACTIVE' && task?.type === 'DO_WANT'" class="w-full max-w-md mb-6">
      <button
        @click="handleCheckIn"
        :disabled="hasCheckedInToday || isCheckingIn"
        class="btn-primary w-full text-[15px]"
        :class="checkInButtonClass"
      >
        <span
          v-if="isCheckingIn"
          class="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
        ></span>
        {{ isCheckingIn ? '打卡中...' : checkInButtonText }}
      </button>
      <p class="mt-2 text-center text-[12px] text-calm-500">{{ checkInButtonSubtext }}</p>
    </div>

    <!-- 历史记录 -->
    <div v-if="checkInHistory.length > 0" class="w-full max-w-md mb-8">
      <div class="card">
        <h3 class="font-medium text-calm-800 mb-3">最近打卡记录</h3>
        <div class="space-y-2">
          <div
            v-for="record in recentCheckIns"
            :key="record.id"
            class="flex items-center justify-between py-2 border-b border-calm-100 last:border-0"
          >
            <div class="flex items-center">
              <div
                class="w-6 h-6 rounded-full flex items-center justify-center mr-2"
                :class="
                  record.isCompleted ? 'bg-primary-100 text-primary-900' : 'bg-calm-100 text-calm-800'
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

    <!-- 返回按钮 -->
    <div class="w-full max-w-md">
      <button @click="goBack" class="min-h-[44px] px-1 text-[13px] text-calm-500 hover:text-calm-700">
        返回首页
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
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
const router = useRouter()
const store = useUrgeStore()

const taskId = ref<string>(route.params.taskId as string)
const task = ref<Task | undefined>()
const isCheckingIn = ref(false)

// 获取任务信息
onMounted(() => {
  task.value = store.tasks.find((t) => t.id === taskId.value)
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
  return hasCheckedInToday.value ? '明天再来吧' : '记录今天的努力'
})

const checkInButtonClass = computed(() => {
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

    // 显示成功提示
    setTimeout(() => {
      // 可以在这里添加成功动画或提示
    }, 300)
  } catch (error) {
    console.error('打卡失败:', error)
    // 可以在这里添加错误提示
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

// 方法：返回首页
const goBack = () => {
  router.push('/')
}
</script>

<style scoped>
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
  .comfort-result {
    animation: none;
  }
}
</style>
