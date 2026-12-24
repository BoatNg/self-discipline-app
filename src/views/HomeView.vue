<template>
  <div>
    <WaveHero :peaks="todayPeaks">
      <p class="text-[14px] text-primary-200">{{ dateLabel }}</p>
      <h1 class="mt-6 text-[36px] font-semibold leading-tight">一念之间</h1>
      <p class="mt-1 text-[14px] text-primary-200">{{ summaryLine }}</p>
      <button
        type="button"
        class="pause-btn"
        :disabled="starting !== null"
        :aria-busy="starting === PAUSE"
        @click="startIntervention()"
      >
        先停 60 秒
      </button>
    </WaveHero>

    <TodayItems />

    <section class="pb-6">
      <div class="flex items-center justify-between">
        <h2 class="text-[17px] font-semibold text-calm-900">我的任务</h2>
        <button
          type="button"
          class="-mr-2 min-h-[44px] px-2 text-[14px] font-medium text-primary-700"
          @click="goToCreateTask"
        >
          新建
        </button>
      </div>

      <EmptyState
        v-if="sortedTasks.length === 0"
        art="seed"
        title="还没有任务"
        hint="写下想养成或戒掉的习惯"
      >
        <button type="button" class="btn-primary" @click="goToCreateTask">新建任务</button>
      </EmptyState>

      <ul v-else class="divide-y divide-calm-200">
        <li
          v-for="task in sortedTasks"
          :key="task.id"
          class="flex min-h-[68px] items-center justify-between gap-4 py-2"
        >
          <div class="min-w-0">
            <p
              class="truncate text-[16px]"
              :class="store.isTaskActive(task) ? 'text-calm-900' : 'text-calm-500'"
            >
              {{ task.name }}
            </p>
            <p v-if="getTaskNote(task)" class="text-[13px] tabular-nums text-calm-500">
              {{ getTaskNote(task) }}
            </p>
          </div>

          <template v-if="store.isTaskActive(task)">
            <!-- 想做的事：圆圈打勾 -->
            <button
              v-if="task.type === 'DO_WANT'"
              type="button"
              class="check-btn"
              :class="{ 'is-done': store.hasCheckedInToday(task.id) }"
              :aria-label="`${store.hasCheckedInToday(task.id) ? '已打卡' : '打卡'}：${task.name}`"
              @click="handleTaskClick(task)"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="m5 12.5 4.5 4.5L19 7.5" />
              </svg>
            </button>
            <!-- 不做的事：冲动来了就停 -->
            <button
              v-else
              type="button"
              class="stop-btn"
              :aria-label="`干预：${task.name}`"
              :disabled="starting !== null"
              :aria-busy="starting === task.id"
              @click="handleTaskClick(task)"
            >
              干预
            </button>
          </template>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import TodayItems from '@/components/items/TodayItems.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import WaveHero from '@/components/WaveHero.vue'
import { notifyError } from '@/utils/notify'
import { getTodayPeaks } from '@/utils/urgeWave'
import type { Task } from '@/types'

const router = useRouter()
const store = useUrgeStore()

const dateLabel = computed(() => {
  const d = new Date()
  const monthDay = d.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })
  const weekday = d.toLocaleDateString('zh-CN', { weekday: 'short' })
  return `${monthDay} ${weekday}`
})

const todayPeaks = computed(() => getTodayPeaks(store.urgeLogs))

const todayResisted = computed(() => {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const from = start.getTime()
  return store.urgeLogs.filter((log) => log.timestamp >= from && log.outcome === 'resisted').length
})

const summaryLine = computed(() => {
  if (store.todayCount === 0) return '今天还没有冲动'
  return `今天抗住 ${todayResisted.value} / 共 ${store.todayCount} 次`
})

// 计算属性：获取排序后的任务列表
const sortedTasks = computed(() => {
  const tasks = [...store.activeTasks]

  return tasks.sort((a, b) => {
    // 1. 按任务类型排序："克"在前，"修"在后
    if (a.type !== b.type) {
      return a.type === 'DONT_WANT' ? -1 : 1
    }

    // 2. 进行中的任务在前，未开始的在后
    const activeA = store.isTaskActive(a)
    const activeB = store.isTaskActive(b)
    if (activeA !== activeB) {
      return activeA ? -1 : 1
    }

    // 3. 按创建时间排序：最新的在前
    return parseInt(b.id) - parseInt(a.id)
  })
})

/** 正在创建冲动记录：PAUSE 表示「先停 60 秒」，否则是任务 id。慢网下连点只建一条 */
const PAUSE = '__pause__'
const starting = ref<string | null>(null)

const startIntervention = async (taskId?: string) => {
  if (starting.value) return
  starting.value = taskId ?? PAUSE
  try {
    // 先创建一个冲动记录（干预类型将在 InterventionView 中设置）
    const urgeLog = await store.startIntervention('TIMER')
    const urgeId = urgeLog.id

    const query: Record<string, string> = {}
    if (taskId) query.taskId = taskId
    if (urgeId) query.urgeId = urgeId

    await router.push({ path: '/intervention', query })
  } catch (err) {
    notifyError(err, '发起干预失败，请稍后重试')
  } finally {
    starting.value = null
  }
}

// 处理任务点击
const handleTaskClick = (task: Task) => {
  // 未开始或已结束的任务都不接受新的打卡/干预
  if (!store.isTaskActive(task)) return

  if (task.type === 'DO_WANT') {
    router.push(`/checkin/${task.id}`)
  } else {
    startIntervention(task.id)
  }
}

// 任务名下方的一行小字；没有值得说的就不显示
const getTaskNote = (task: Task) => {
  if (!store.isTaskActive(task)) return '未开始'
  const streak = store.getTaskStreak(task.id)
  return streak > 0 ? `连续 ${streak} 天` : ''
}

// 跳转到创建任务页面
const goToCreateTask = () => {
  router.push('/task/create')
}
</script>

<style scoped>
.pause-btn {
  @apply mt-6 min-h-[56px] w-full rounded-full bg-white text-[17px] font-semibold text-primary-800
         transition-colors duration-200 active:bg-primary-100;
}

.pause-btn:focus-visible {
  outline-color: white;
}

.check-btn {
  @apply flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-calm-300
         text-transparent transition-colors duration-200 active:border-primary-600;
}

.check-btn.is-done {
  @apply border-primary-600 bg-primary-600 text-white;
}

.stop-btn {
  @apply min-h-[44px] shrink-0 rounded-full bg-primary-100 px-5 text-[14px] font-medium
         text-primary-800 transition-colors duration-200 active:bg-primary-200;
}
</style>
