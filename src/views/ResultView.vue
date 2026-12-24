<template>
  <div class="focus-screen">
    <div class="mx-auto flex w-full max-w-md flex-1 flex-col">
      <h1 class="focus-title mt-14">这次怎么样？</h1>

      <div class="mt-8 grid gap-3">
        <button
          type="button"
          class="outcome"
          :class="{ 'is-selected': selectedOutcome === 'resisted' }"
          :aria-pressed="selectedOutcome === 'resisted'"
          @click="selectOutcome('resisted', $event)"
        >
          我扛住了
        </button>
        <button
          type="button"
          class="outcome"
          :class="{ 'is-selected': selectedOutcome === 'relapsed' }"
          :aria-pressed="selectedOutcome === 'relapsed'"
          @click="selectOutcome('relapsed')"
        >
          我没扛住
          <span v-if="selectedOutcome === 'relapsed'" class="text-[15px] font-normal">
            没关系，停下来就算数
          </span>
        </button>
      </div>

      <button
        v-if="store.isInIntervention"
        type="button"
        class="mt-5 flex min-h-[52px] w-full items-center justify-between gap-3 text-left text-[16px]"
        @click="showTaskSelection = true"
      >
        <span class="shrink-0 text-primary-200">关联任务</span>
        <span class="flex min-w-0 items-center gap-1">
          <span class="truncate">{{ getSelectedTaskName() || '不关联' }}</span>
          <ChevronRight class="text-primary-300" />
        </span>
      </button>

      <button
        type="button"
        class="btn-invert mt-auto"
        :disabled="!selectedOutcome || completing"
        :aria-busy="completing"
        @click="completeIntervention"
      >
        {{ completing ? '保存中...' : '完成记录' }}
      </button>
    </div>

    <!-- 全屏庆祝散花 -->
    <Teleport to="body">
      <div v-if="bursting" class="pointer-events-none fixed inset-0 z-[60]" aria-hidden="true">
        <span
          class="burst-ring"
          :style="{ left: burstOrigin.x + 'px', top: burstOrigin.y + 'px' }"
        ></span>
        <span
          class="burst-ring burst-ring--delay"
          :style="{ left: burstOrigin.x + 'px', top: burstOrigin.y + 'px' }"
        ></span>
        <span
          v-for="(p, i) in particles"
          :key="i"
          class="confetti"
          :style="{
            left: burstOrigin.x + 'px',
            top: burstOrigin.y + 'px',
            width: p.w + 'px',
            height: p.h + 'px',
            borderRadius: p.radius,
            background: p.c,
            '--x': p.x + 'px',
            '--y': p.y + 'px',
            '--rot': p.rot + 'deg',
            animationDuration: p.dur + 's',
            animationDelay: p.delay + 's'
          }"
        ></span>
      </div>
    </Teleport>

    <BaseSheet :open="showTaskSelection" label="关联任务" @close="showTaskSelection = false">
      <ul class="divide-y divide-calm-200">
        <li v-for="task in store.activeDontWantTasks" :key="task.id">
          <button
            type="button"
            class="row-link"
            :aria-pressed="selectedTaskId === task.id"
            @click="selectTask(task.id)"
          >
            <span class="min-w-0 truncate">{{ task.name }}</span>
            <span v-if="selectedTaskId === task.id" class="shrink-0 text-[14px] text-primary-700">
              已选
            </span>
          </button>
        </li>
        <li>
          <button type="button" class="row-link !text-calm-500" @click="clearTaskSelection">
            不关联
          </button>
        </li>
      </ul>
      <form class="mt-3 flex gap-2" @submit.prevent="addTaskFromResult">
        <input
          v-model="newTaskName"
          type="text"
          aria-label="新任务名称"
          placeholder="新任务，例如：不刷短视频"
          class="field-input min-w-0 flex-1"
        />
        <button
          type="submit"
          :disabled="!newTaskName.trim() || addingTask"
          :aria-busy="addingTask"
          class="btn-primary shrink-0"
        >
          {{ addingTask ? '添加中...' : '添加' }}
        </button>
      </form>
    </BaseSheet>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { notifyError } from '@/utils/notify'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import ChevronRight from '@/components/ui/ChevronRight.vue'
import type { Outcome } from '@/types'

const router = useRouter()
const route = useRoute()
const store = useUrgeStore()
const selectedOutcome = ref<Outcome>(null)
const bursting = ref(false)
const burstOrigin = ref({ x: 0, y: 0 })
const particles = ref<
  Array<{
    x: number
    y: number
    w: number
    h: number
    radius: string
    c: string
    delay: number
    dur: number
    rot: number
  }>
>([])
let burstTimer: ReturnType<typeof setTimeout> | null = null

const burstColors = ['#ffffff', '#b9e1d0', '#8acbb4', '#56af93', '#e6c6b0', '#d3a184']

const triggerBurst = (event?: MouseEvent) => {
  const target = event?.currentTarget as HTMLElement | undefined
  const rect = target?.getBoundingClientRect()
  burstOrigin.value = rect
    ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    : { x: window.innerWidth / 2, y: window.innerHeight / 2 }

  particles.value = Array.from({ length: 110 }, (_, i) => {
    const angle = Math.random() * Math.PI * 2
    const distance = 90 + Math.random() * 270
    const size = 5 + Math.random() * 8
    const shape = i % 4
    let w = size
    let h = size
    let radius = '2px'
    if (shape === 0) {
      radius = '50%'
    } else if (shape === 2) {
      w = size * 2.4
      h = Math.max(2, size * 0.32)
    } else if (shape === 3) {
      w = Math.max(2, size * 0.32)
      h = size * 2.4
    }
    return {
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance * 0.85 - 40,
      w,
      h,
      radius,
      c: burstColors[i % burstColors.length],
      delay: Math.random() * 0.18,
      dur: 1.2 + Math.random() * 0.9,
      rot: (Math.random() - 0.5) * 1080
    }
  })
  bursting.value = true
  if (burstTimer) clearTimeout(burstTimer)
  burstTimer = setTimeout(() => {
    bursting.value = false
  }, 3200)
}
const selectedTaskId = ref<string | undefined>(undefined)
const showTaskSelection = ref(false)
const newTaskName = ref('')

// 从路由查询参数中获取任务ID
onMounted(() => {
  const taskIdFromRoute = route.query.taskId as string

  // 从路由带了任务就优先用它，否则默认关联第一个「克」任务
  if (taskIdFromRoute) {
    const task = store.activeDontWantTasks.find((t) => t.id === taskIdFromRoute)
    if (task) {
      selectedTaskId.value = taskIdFromRoute
      return
    }
  }
  const firstDontWant = store.activeDontWantTasks[0]
  if (firstDontWant) selectedTaskId.value = firstDontWant.id
})

const selectOutcome = (outcome: 'resisted' | 'relapsed', event?: MouseEvent) => {
  selectedOutcome.value = outcome
  if (outcome === 'resisted') triggerBurst(event)
}

const selectTask = (taskId: string) => {
  selectedTaskId.value = taskId
  showTaskSelection.value = false
}

const clearTaskSelection = () => {
  selectedTaskId.value = undefined
  showTaskSelection.value = false
}

const addingTask = ref(false)

const addTaskFromResult = async () => {
  const name = newTaskName.value.trim()
  if (!name || addingTask.value) return
  addingTask.value = true
  try {
    const newTask = await store.addTask(name)
    // 自动关联新创建的任务
    selectedTaskId.value = newTask.id
    newTaskName.value = ''
    showTaskSelection.value = false
  } catch (err) {
    notifyError(err, '创建任务失败，请稍后重试')
  } finally {
    addingTask.value = false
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

const completing = ref(false)

const completeIntervention = async () => {
  if (!selectedOutcome.value || completing.value) return
  completing.value = true
  try {
    await store.completeIntervention(selectedOutcome.value, selectedTaskId.value)
    await router.push('/')
  } catch (err) {
    notifyError(err, '保存记录失败，请稍后重试')
  } finally {
    completing.value = false
  }
}
</script>

<style scoped>
.outcome {
  @apply flex min-h-[88px] flex-col items-start justify-center rounded-2xl bg-primary-700 px-5
         text-left text-[20px] font-semibold transition-colors duration-200;
}

.outcome.is-selected {
  @apply bg-primary-300 text-primary-900;
}

.confetti {
  position: absolute;
  animation-name: confetti-fly;
  animation-timing-function: cubic-bezier(0.15, 0.72, 0.3, 1);
  animation-fill-mode: forwards;
}

@keyframes confetti-fly {
  0% {
    opacity: 1;
    transform: translate(-50%, -50%) rotate(0deg) scale(1);
  }
  70% {
    opacity: 0.95;
  }
  100% {
    opacity: 0;
    transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y))) rotate(var(--rot))
      scale(0.55);
  }
}

.burst-ring {
  position: absolute;
  width: 44px;
  height: 44px;
  margin: -22px 0 0 -22px;
  border-radius: 50%;
  border: 2px solid rgba(185, 225, 208, 0.6);
  animation: burst-ring-out 0.85s cubic-bezier(0.15, 0.72, 0.3, 1) forwards;
}

.burst-ring--delay {
  animation-delay: 0.1s;
  border-color: rgba(154, 95, 65, 0.4);
}

@keyframes burst-ring-out {
  from {
    opacity: 0.9;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(8);
  }
}

@media (prefers-reduced-motion: reduce) {
  .confetti,
  .burst-ring {
    display: none;
  }
}
</style>
