<template>
  <div class="animate-page-enter flex flex-col min-h-[calc(100vh-120px)]">
    <!-- 今日 -->
    <section class="mb-7">
      <p class="eyebrow">今天</p>
      <div class="mt-1.5 flex items-baseline justify-between gap-4">
        <h2 class="text-[22px] font-semibold tracking-tight text-calm-900">{{ dateLabel }}</h2>
        <p class="text-[13px] text-calm-500">{{ summaryLine }}</p>
      </div>
    </section>

    <!-- 主行动 -->
    <button
      @click="startIntervention()"
      class="group relative mb-7 w-full overflow-hidden rounded-2xl border border-primary-200 bg-primary-50 px-6 py-6 text-left transition-all duration-200 ease-swift hover:border-primary-300 hover:bg-primary-100 active:translate-y-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 focus-visible:ring-offset-2 focus-visible:ring-offset-calm-50"
    >
      <!-- 很淡的呼吸波纹，避免纯色块 -->
      <svg
        class="pointer-events-none absolute -bottom-12 -right-8 h-44 w-44 text-primary-300/45"
        viewBox="0 0 176 176"
        fill="none"
        stroke="currentColor"
        stroke-width="1.2"
        aria-hidden="true"
      >
        <circle cx="88" cy="88" r="40" />
        <circle cx="88" cy="88" r="58" />
        <circle cx="88" cy="88" r="76" />
      </svg>
      <p class="relative text-[11px] font-medium uppercase tracking-[0.14em] text-primary-700">冲动来了</p>
      <p class="relative mt-2 pr-16 text-[20px] font-semibold tracking-tight text-primary-900">先停 60 秒</p>
      <p class="relative mt-1.5 pr-16 text-[13px] text-primary-700/80">不用解释，不用选任务</p>
      <span
        class="absolute right-6 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-primary-600 text-white transition-transform duration-200 group-hover:translate-x-0.5"
        aria-hidden="true"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M5 12h14" />
          <path d="m13 6 6 6-6 6" />
        </svg>
      </span>
    </button>

    <!-- 今日数据 -->
    <section class="mb-9">
      <div class="grid grid-cols-4 divide-x divide-calm-200 border-y border-calm-200">
        <div class="py-4 pr-3">
          <p class="text-[11px] text-calm-500">冲动</p>
          <p class="stat-value mt-1.5">{{ store.todayCount }}</p>
        </div>
        <div class="px-3 py-4">
          <p class="text-[11px] text-calm-500">抗住</p>
          <p class="stat-value mt-1.5">{{ todayResisted }}</p>
        </div>
        <div class="px-3 py-4">
          <p class="text-[11px] text-calm-500">打卡</p>
          <p class="stat-value mt-1.5">{{ store.todayCheckInCount }}</p>
        </div>
        <div class="py-4 pl-3">
          <p class="text-[11px] text-calm-500">完成率</p>
          <p class="stat-value mt-1.5">
            {{ store.todayDoWantCompletionRate }}<span class="text-[14px] font-normal text-calm-400">%</span>
          </p>
        </div>
      </div>
    </section>

    <!-- 任务 -->
    <section class="mb-9">
      <div class="mb-3 flex items-baseline justify-between">
        <h3 class="section-title">我的任务</h3>
        <button
          @click="goToCreateTask"
          class="min-h-[44px] px-1 text-[13px] font-medium text-primary-700 hover:text-primary-800"
        >
          新建
        </button>
      </div>

      <div
        v-if="sortedTasks.length === 0"
        class="rounded-xl border border-dashed border-calm-300 bg-calm-50/40 px-5 py-7 text-center"
      >
        <img :src="habitImg" alt="" class="mx-auto mb-4 h-32 w-auto select-none" />
        <p class="text-[14px] text-calm-600">还没有任务</p>
        <p class="mt-1 text-[13px] leading-relaxed text-calm-400">
          把想改掉的习惯写下来，冲动时就有地方放
        </p>
        <button @click="goToCreateTask" class="btn-secondary mt-4 min-h-[40px] px-4 py-2 text-[13px]">
          创建第一个任务
        </button>
      </div>

      <ul v-else class="space-y-3">
        <li
          v-for="task in sortedTasks"
          :key="task.id"
          class="card card-hover flex items-center justify-between gap-4 p-4"
        >
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span
                class="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                :class="
                  task.type === 'DO_WANT'
                    ? 'bg-primary-50 text-primary-700'
                    : 'bg-calm-100 text-calm-600'
                "
              >
                {{ task.type === 'DO_WANT' ? '想做' : '不做' }}
              </span>
              <p class="truncate text-[15px] font-medium text-calm-900">{{ task.name }}</p>
            </div>
            <p class="mt-1 text-[12px] text-calm-500">{{ getTaskStatusText(task) }}</p>
          </div>

          <button
            @click="handleTaskClick(task)"
            class="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-full px-4 text-[13px] font-medium transition-colors duration-200"
            :class="getTaskButtonClass(task)"
          >
            {{ getTaskButtonText(task) }}
          </button>
        </li>
      </ul>
    </section>

    <!-- 念 -->
    <section class="mb-9">
      <div class="mb-3 flex items-baseline justify-between">
        <h3 class="section-title">念</h3>
        <div class="flex items-center gap-3">
          <button
            @click="goToNewNian"
            class="min-h-[44px] text-[13px] font-medium text-primary-700 hover:text-primary-800"
          >
            写一念
          </button>
          <button
            v-if="store.recentNians.length > 0"
            @click="goToNianList"
            class="min-h-[44px] text-[13px] text-calm-500 hover:text-calm-700"
          >
            全部
          </button>
        </div>
      </div>

      <div
        v-if="store.recentNians.length === 0"
        class="rounded-xl border border-dashed border-calm-300 bg-calm-50/40 px-5 py-6 text-center"
      >
        <img :src="diaryImg" alt="" class="mx-auto mb-3 h-28 w-auto select-none" />
        <p class="text-[14px] text-calm-600">记录经验感悟，沉淀成长</p>
        <button
          @click="goToNewNian"
          class="mt-3 min-h-[44px] text-[13px] font-medium text-primary-700 hover:text-primary-800"
        >
          写下第一念
        </button>
      </div>

      <ul v-else class="space-y-3">
        <li
          v-for="nian in store.recentNians"
          :key="nian.id"
          @click="goToNianDetail(nian.id)"
          class="card card-hover cursor-pointer p-4"
        >
          <div class="mb-1.5 flex items-center gap-2">
            <span class="text-[15px]">{{ moodIcon(nian.mood) }}</span>
            <span class="text-[11px] text-calm-400">{{ formatDate(nian.timestamp) }}</span>
          </div>
          <div
            class="line-clamp-2 text-[14px] leading-relaxed text-calm-700"
            v-html="nian.content"
          ></div>
          <div v-if="nian.tags.length > 0" class="mt-2 flex flex-wrap gap-1.5">
            <span
              v-for="tag in nian.tags"
              :key="tag"
              class="rounded-full bg-calm-100 px-2 py-0.5 text-[11px] text-calm-600"
            >
              #{{ tag }}
            </span>
          </div>
        </li>
      </ul>
    </section>

    <!-- 使用说明：低频信息，收起来 -->
    <details class="rounded-xl border border-calm-200 bg-white px-4 py-3">
      <summary
        class="flex min-h-[32px] cursor-pointer list-none items-center text-[13px] font-medium text-calm-600"
      >
        使用说明
      </summary>
      <ul class="mt-2 space-y-1.5 text-[13px] leading-relaxed text-calm-500">
        <li>有冲动时，点上面的「先停 60 秒」</li>
        <li>想培养习惯，点任务右侧的按钮</li>
        <li>不需要解释原因，退出干预不算失败</li>
        <li>所有数据只保存在你的设备上</li>
      </ul>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import habitImg from '@/assets/illustrations/healthy-habit.svg'
import diaryImg from '@/assets/illustrations/diary.svg'
import { useRouter } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import type { Task, TaskStatus } from '@/types'
import type { NianMood } from '@/types'

const router = useRouter()
const store = useUrgeStore()

const dateLabel = computed(() => {
  const d = new Date()
  const monthDay = d.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })
  const weekday = d.toLocaleDateString('zh-CN', { weekday: 'long' })
  return `${monthDay} · ${weekday}`
})

const todayResisted = computed(() => {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const from = start.getTime()
  return store.urgeLogs.filter((log) => log.timestamp >= from && log.outcome === 'resisted').length
})

const summaryLine = computed(() => {
  if (store.todayCount === 0) return '今天还没有冲动记录'
  return `抗住 ${todayResisted.value} / 共 ${store.todayCount} 次`
})

const moodIcon = (mood: NianMood): string => {
  const map: Record<NianMood, string> = {
    calm: '😌',
    happy: '😊',
    neutral: '😐',
    anxious: '😰',
    sad: '😢',
    angry: '😤'
  }
  return map[mood] || '😐'
}

const formatDate = (ts: number): string => {
  const d = new Date(ts)
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hour = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${month}-${day} ${hour}:${min}`
}

const goToNianList = () => router.push('/nian')
const goToNianDetail = (id: string) => router.push(`/nian/${id}`)
const goToNewNian = () => router.push('/nian/new')

// 计算属性：获取排序后的任务列表
const sortedTasks = computed(() => {
  const tasks = [...store.activeTasks]

  return tasks.sort((a, b) => {
    // 1. 按任务类型排序："我不要"在前，"我想要"在后
    if (a.type !== b.type) {
      return a.type === 'DONT_WANT' ? -1 : 1
    }

    // 2. 按任务状态排序：活跃任务在前，未开始/已完成/失败/过期在后
    const statusA = store.calculateTaskStatus(a)
    const statusB = store.calculateTaskStatus(b)

    const getStatusPriority = (status: TaskStatus): number => {
      if (status === 'ACTIVE' && store.isTaskActive(a)) return 1 // 活跃中的任务
      if (status === 'ACTIVE') return 2 // 未开始的任务
      return 3 // 已完成/失败/过期的任务
    }

    const priorityA = getStatusPriority(statusA)
    const priorityB = getStatusPriority(statusB)

    if (priorityA !== priorityB) {
      return priorityA - priorityB
    }

    // 3. 按创建时间排序：最新的在前
    return parseInt(b.id) - parseInt(a.id)
  })
})

const startIntervention = (taskId?: string) => {
  // 先创建一个冲动记录（干预类型将在 InterventionView 中设置）
  const urgeLog = store.startIntervention('TIMER')
  const urgeId = urgeLog.id

  const query: Record<string, string> = {}
  if (taskId) query.taskId = taskId
  if (urgeId) query.urgeId = urgeId

  router.push({ path: '/intervention', query }).catch((err) => {
    console.error('路由跳转失败:', err)
  })
}

// 处理任务点击
const handleTaskClick = (task: Task) => {
  const status = store.calculateTaskStatus(task)

  if (task.type === 'DO_WANT') {
    if (!store.isTaskActive(task) || status === 'COMPLETED' || status === 'FAILED') {
      return
    }
    router.push(`/checkin/${task.id}`)
  } else {
    startIntervention(task.id)
  }
}

// 获取任务状态文本
const getTaskStatusText = (task: Task) => {
  const status = store.calculateTaskStatus(task)

  if (task.type === 'DONT_WANT') {
    const stats = store.getTaskStats(task.id)
    if (stats) {
      const resistedCount = stats.resistedCount || 0
      const totalCount = stats.associationCount || 0
      return `冲动 ${totalCount} 次，抗住 ${resistedCount} 次`
    }
    return '尚未关联冲动记录'
  }

  switch (status) {
    case 'ACTIVE': {
      if (!store.isTaskActive(task)) {
        return '未开始'
      }
      const hasCheckedIn = store.hasCheckedInToday(task.id)
      return hasCheckedIn ? '今日已打卡' : '今日未打卡'
    }
    case 'COMPLETED':
      return '已完成'
    case 'FAILED':
      return '未完成'
    case 'EXPIRED':
      return '已过期'
    default:
      return '未知状态'
  }
}

// 获取任务按钮文本
const getTaskButtonText = (task: Task) => {
  if (task.type === 'DO_WANT') {
    const hasCheckedIn = store.hasCheckedInToday(task.id)
    return hasCheckedIn ? '已打卡' : '打卡'
  } else {
    return '干预'
  }
}

// 获取任务按钮样式
const getTaskButtonClass = (task: Task) => {
  const status = store.calculateTaskStatus(task)

  if (task.type === 'DO_WANT') {
    const hasCheckedIn = store.hasCheckedInToday(task.id)

    if (!store.isTaskActive(task) || status === 'COMPLETED' || status === 'FAILED') {
      return 'border border-calm-200 bg-calm-50 text-calm-400 cursor-not-allowed'
    }

    return hasCheckedIn
      ? 'border border-primary-200 bg-primary-50 text-primary-700 cursor-default'
      : 'bg-primary-600 text-white hover:bg-primary-700'
  } else {
    return 'border border-calm-300 bg-white text-calm-800 hover:border-calm-400 hover:bg-calm-100'
  }
}

// 跳转到创建任务页面
const goToCreateTask = () => {
  router.push('/task/create')
}
</script>
