<template>
  <div class="animate-page-enter flex flex-col min-h-[calc(100vh-120px)]">
    <div class="mb-6">
      <p class="eyebrow">最后一步</p>
      <h2 class="mt-1.5 text-[22px] font-semibold tracking-tight text-calm-900">这次怎么样？</h2>
      <p class="mt-1 text-[13px] text-calm-500">选一个最符合你现在的状态</p>
    </div>

    <div class="mb-5 grid w-full max-w-md grid-cols-1 gap-3">
      <button
        @click="selectOutcome('resisted')"
        class="card card-hover relative flex items-center gap-4 overflow-visible p-5 text-left"
        :class="selectedOutcome === 'resisted' ? '!border-primary-400 !bg-primary-50' : ''"
      >
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          :class="selectedOutcome === 'resisted' ? 'bg-primary-600 text-white' : 'bg-calm-100 text-calm-600'"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>
        </span>
        <span class="min-w-0">
          <span class="block text-[15px] font-semibold text-calm-900">我扛住了</span>
          <span class="mt-0.5 block text-[12px] text-calm-500">冲动过去了，我没有屈服</span>
        </span>

        <span
          v-if="bursting"
          class="pointer-events-none absolute left-1/2 top-1/2"
          aria-hidden="true"
        >
          <span
            v-for="(p, i) in particles"
            :key="i"
            class="confetti"
            :style="{ '--x': p.x + 'px', '--y': p.y + 'px', background: p.c }"
          ></span>
        </span>
      </button>

      <button
        @click="selectOutcome('relapsed')"
        class="card card-hover flex items-center gap-4 p-5 text-left"
        :class="selectedOutcome === 'relapsed' ? '!border-calm-400 !bg-calm-100' : ''"
      >
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          :class="selectedOutcome === 'relapsed' ? 'bg-calm-600 text-white' : 'bg-calm-100 text-calm-600'"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>
        </span>
        <span class="min-w-0">
          <span class="block text-[15px] font-semibold text-calm-900">我没扛住</span>
          <span class="mt-0.5 block text-[12px] text-calm-500">我还是做了，但没关系</span>
        </span>
      </button>
    </div>

    <p class="mb-6 max-w-sm text-center text-[12px] leading-relaxed text-calm-400">
      两种结果都算数，使用工具本身就是进步
    </p>

    <div v-if="store.isInIntervention" class="mb-5 w-full max-w-md">
      <div class="card p-4">
        <p class="text-[13px] font-medium text-calm-700">
          关联「克」任务<span class="font-normal text-calm-400">（可选）</span>
        </p>

        <div
          v-if="selectedTaskId"
          class="mt-3 flex items-center justify-between rounded-lg border border-primary-200 bg-primary-50 p-3"
        >
          <div class="flex items-center gap-2">
            <span class="flex h-5 w-5 items-center justify-center rounded-full bg-primary-600 text-white">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>
            </span>
            <span class="text-[13px] font-medium text-primary-700">{{ getSelectedTaskName() }}</span>
          </div>
          <button @click="clearTaskSelection" class="min-h-[36px] px-1 text-[12px] text-calm-500 hover:text-calm-700">
            取消
          </button>
        </div>

        <button
          @click="showTaskSelection = true"
          class="btn-secondary mt-3 w-full text-[13px] text-primary-700"
        >
          {{ selectedTaskId ? '更换任务' : '选择「克」任务' }}
        </button>

        <div v-if="store.tasks.filter((t) => t.type === 'DONT_WANT').length === 0" class="mt-3">
          <p class="mb-2 text-[12px] text-calm-400">还没有「克」类型的任务</p>
          <button
            @click="showAddTask = true"
            class="btn-secondary w-full text-[13px] text-primary-700"
          >
            添加新任务
          </button>
        </div>
      </div>
    </div>

    <button
      @click="completeIntervention"
      class="btn-primary mt-auto w-full max-w-md"
      :disabled="!selectedOutcome"
    >
      完成记录
    </button>

    <Teleport to="body">
    <!-- 任务选择：底部抽屉 -->
    <div
      v-if="showTaskSelection"
      class="sheet-mask fixed inset-0 z-50 flex items-end justify-center bg-calm-900/40 sm:items-center sm:p-4"
      @click.self="showTaskSelection = false"
    >
      <div
        class="sheet-panel flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white sm:rounded-2xl"
      >
        <div class="pt-3 sm:hidden">
          <div class="mx-auto h-1 w-10 rounded-full bg-calm-200"></div>
        </div>

        <div class="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
          <h3 class="text-[16px] font-semibold tracking-tight text-calm-900">
            这次冲动更像是哪个任务？
          </h3>
          <button
            @click="showTaskSelection = false"
            aria-label="关闭"
            class="-mr-2 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-calm-400 transition-colors hover:bg-calm-100 hover:text-calm-700"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div class="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 pb-4">
          <button
            v-for="task in store.tasks.filter((t) => t.type === 'DONT_WANT')"
            :key="task.id"
            @click="selectTask(task.id)"
            class="flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors duration-200"
            :class="
              selectedTaskId === task.id
                ? 'border-primary-400 bg-primary-50'
                : 'border-calm-200 bg-white hover:border-calm-300 hover:bg-calm-50'
            "
          >
            <span
              class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"
              :class="
                selectedTaskId === task.id
                  ? 'border-primary-600 bg-primary-600 text-white'
                  : 'border-calm-300 text-transparent'
              "
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="3"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="m5 12 4 4L19 6" />
              </svg>
            </span>
            <span class="min-w-0 flex-1 truncate text-[14px] text-calm-800">{{ task.name }}</span>
          </button>

          <div
            v-if="store.tasks.filter((t) => t.type === 'DONT_WANT').length === 0"
            class="rounded-xl border border-dashed border-calm-300 px-4 py-6 text-center text-[13px] text-calm-400"
          >
            还没有「克」任务
          </div>
        </div>

        <div class="border-t border-calm-200 px-5 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
          <button
            @click="clearTaskSelection"
            class="flex min-h-[44px] w-full items-center justify-center rounded-full text-[13px] text-calm-500 transition-colors hover:bg-calm-50 hover:text-calm-700"
          >
            不确定 / 不关联
          </button>
        </div>
      </div>
    </div>

    </Teleport>

    <Teleport to="body">
    <!-- 快速添加任务 -->
    <div
      v-if="showAddTask"
      class="sheet-mask fixed inset-0 z-50 flex items-center justify-center bg-calm-900/40 p-5"
      @click.self="showAddTask = false"
    >
      <div class="sheet-panel w-full max-w-sm rounded-2xl bg-white p-5">
        <div class="mb-4 flex items-start justify-between gap-3">
          <h3 class="text-[16px] font-semibold tracking-tight text-calm-900">添加新任务</h3>
          <button
            @click="showAddTask = false"
            aria-label="关闭"
            class="-mr-2 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-calm-400 transition-colors hover:bg-calm-100 hover:text-calm-700"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <input
          v-model="newTaskName"
          type="text"
          placeholder="例如：不刷短视频"
          class="w-full rounded-xl border border-calm-300 px-4 py-3 text-[15px] text-calm-900 placeholder:text-calm-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
          @keyup.enter="addTaskFromResult"
        />

        <div class="mt-4 flex gap-3">
          <button @click="showAddTask = false" class="btn-secondary flex-1">取消</button>
          <button
            @click="addTaskFromResult"
            :disabled="!newTaskName.trim()"
            class="btn-primary flex-1"
          >
            添加
          </button>
        </div>
      </div>
    </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import type { Outcome } from '@/types'

const router = useRouter()
const route = useRoute()
const store = useUrgeStore()
const selectedOutcome = ref<Outcome>(null)
const bursting = ref(false)
const particles = ref<Array<{ x: number; y: number; c: string }>>([])
let burstTimer: ReturnType<typeof setTimeout> | null = null

const burstColors = ['#1b5f4b', '#9a5f41', '#56af93', '#d3a184']

const triggerBurst = () => {
  particles.value = Array.from({ length: 16 }, (_, i) => {
    const angle = (Math.PI * 2 * i) / 16 + Math.random() * 0.5
    const distance = 44 + Math.random() * 34
    return {
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance - 8,
      c: burstColors[i % burstColors.length]
    }
  })
  bursting.value = true
  if (burstTimer) clearTimeout(burstTimer)
  burstTimer = setTimeout(() => {
    bursting.value = false
  }, 720)
}
const selectedTaskId = ref<string | undefined>(undefined)
const showTaskSelection = ref(false)
const showAddTask = ref(false)
const newTaskName = ref('')

// 从路由查询参数中获取任务ID和干预ID
onMounted(() => {
  const taskIdFromRoute = route.query.taskId as string
  const urgeIdFromRoute = route.query.urgeId as string

  console.log('结果页面接收到的参数:', { taskIdFromRoute, urgeIdFromRoute })

  // 从路由带了任务就优先用它，否则默认关联第一个「克」任务
  if (taskIdFromRoute) {
    const task = store.tasks.find((t) => t.id === taskIdFromRoute && t.type === 'DONT_WANT')
    if (task) {
      selectedTaskId.value = taskIdFromRoute
      return
    }
  }
  const firstDontWant = store.tasks.find((t) => t.type === 'DONT_WANT')
  if (firstDontWant) selectedTaskId.value = firstDontWant.id
})

const selectOutcome = (outcome: 'resisted' | 'relapsed') => {
  selectedOutcome.value = outcome
  if (outcome === 'resisted') triggerBurst()
}

const selectTask = (taskId: string) => {
  selectedTaskId.value = taskId
  showTaskSelection.value = false
}

const clearTaskSelection = () => {
  selectedTaskId.value = undefined
  showTaskSelection.value = false
}

const addTaskFromResult = () => {
  if (newTaskName.value.trim()) {
    const newTask = store.addTask(newTaskName.value.trim())
    // 自动关联新创建的任务
    selectedTaskId.value = newTask.id
    newTaskName.value = ''
    showAddTask.value = false
  }
}

const getSelectedTaskName = () => {
  if (!selectedTaskId.value) return ''
  const task = store.tasks.find((t) => t.id === selectedTaskId.value)
  return task ? task.name : ''
}

onUnmounted(() => {
  if (burstTimer) clearTimeout(burstTimer)
})

const completeIntervention = () => {
  if (selectedOutcome.value) {
    store.completeIntervention(selectedOutcome.value, selectedTaskId.value)
    router.push('/')
  }
}
</script>

<style scoped>
.confetti {
  position: absolute;
  width: 7px;
  height: 7px;
  border-radius: 2px;
  animation: confetti-burst 0.7s cubic-bezier(0.22, 0.61, 0.36, 1) forwards;
}

@keyframes confetti-burst {
  from {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1) rotate(0deg);
  }
  to {
    opacity: 0;
    transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y))) scale(0.5) rotate(160deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .confetti {
    display: none;
  }
}

@keyframes sheet-up {
  from {
    opacity: 0;
    transform: translateY(28px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes mask-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.sheet-panel {
  animation: sheet-up 0.24s cubic-bezier(0.22, 0.61, 0.36, 1) both;
}

.sheet-mask {
  animation: mask-in 0.18s ease both;
}

@media (prefers-reduced-motion: reduce) {
  .sheet-panel,
  .sheet-mask {
    animation: none;
  }
}
</style>
