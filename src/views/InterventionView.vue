<template>
  <div class="animate-page-enter flex flex-col min-h-[calc(100vh-60px)] safe-insets">
    <div class="flex justify-start">
      <button
        @click="cancelIntervention"
        aria-label="退出干预"
        class="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-calm-500 transition-colors hover:bg-calm-100 hover:text-calm-800"
      >
        <svg
          width="18"
          height="18"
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

    <div v-if="showSelection" class="flex flex-1 flex-col items-center">
      <div class="mb-7 text-center">
        <p class="eyebrow">干预</p>
        <h2 class="mt-1.5 text-[22px] font-semibold tracking-tight text-calm-900">选一个方式停下来</h2>
        <p class="mt-1.5 text-[13px] text-calm-500">不用想太多，先选一个试试</p>
      </div>

      <div class="mb-5 w-full max-w-md space-y-2.5">
        <button
          v-for="intervention in interventions"
          :key="intervention.type"
          @click="selectIntervention(intervention.type)"
          class="card card-hover flex w-full items-start gap-4 p-4 text-left"
          :class="
            selectedType === intervention.type
              ? '!border-primary-400 !bg-primary-50'
              : ''
          "
        >
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
            :class="
              selectedType === intervention.type
                ? 'bg-primary-600 text-white'
                : 'bg-calm-100 text-calm-600'
            "
          >
            <svg
              v-if="intervention.icon === 'clock'"
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            <svg
              v-else-if="intervention.icon === 'wind'"
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M3 8h11a3 3 0 1 0-3-3" />
              <path d="M3 12h15a3 3 0 1 1-3 3" />
              <path d="M3 16h7a2.5 2.5 0 1 1-2.5 2.5" />
            </svg>
            <svg
              v-else-if="intervention.icon === 'chat'"
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M20 15a3 3 0 0 1-3 3H8l-4 3V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v9Z" />
            </svg>
            <svg
              v-else
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M20.6 13.4 12 22l-9-9V4a1 1 0 0 1 1-1h9l7.6 7.6a2 2 0 0 1 0 2.8Z" />
              <circle cx="7.5" cy="7.5" r="1.2" />
            </svg>
          </span>
          <span class="min-w-0">
            <span class="block text-[15px] font-medium text-calm-900">{{ intervention.title }}</span>
            <span class="mt-0.5 block text-[12px] leading-relaxed text-calm-500">
              {{ intervention.description }}
            </span>
          </span>
        </button>
      </div>

      <button @click="selectRandom" class="btn-secondary">帮我随机选一个</button>
    </div>

    <div v-else class="flex-1">
      <component :is="currentComponent" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { shallowRef, onMounted, provide, ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import TimerStep from '@/components/TimerStep.vue'
import BreatheStep from '@/components/BreatheStep.vue'
import DumpStep from '@/components/DumpStep.vue'
import EmotionStep from '@/components/EmotionStep.vue'
import type { InterventionType } from '@/types'

const router = useRouter()
const route = useRoute()
const store = useUrgeStore()
const currentComponent = shallowRef()
const showSelection = ref(true)
const selectedType = ref<InterventionType | null>(null)
const interventions = ref([
  {
    type: 'TIMER' as InterventionType,
    title: '等待',
    description: '什么都不做，看着时间过去',
    icon: 'clock'
  },
  {
    type: 'BREATHE' as InterventionType,
    title: '呼吸',
    description: '跟着呼吸节奏，平静内心。吐气，准备开始',
    icon: 'wind'
  },
  {
    type: 'DUMP' as InterventionType,
    title: '倾诉',
    description: '把此刻感受写下来',
    icon: 'chat'
  },
  {
    type: 'EMOTION' as InterventionType,
    title: '情绪标定',
    description: '识别并标记此刻的负面情绪',
    icon: 'emotion'
  }
])

// 从路由查询参数中获取任务ID和干预ID
const taskIdFromRoute = route.query.taskId as string
const urgeIdFromRoute = route.query.urgeId as string

// 初始化冲动记录（但不指定干预类型）
let urgeLog: any = null

onMounted(() => {
  // 创建冲动记录，但不指定干预类型
  if (urgeIdFromRoute) {
    // 如果从路由传入了干预ID，找到对应的冲动记录
    urgeLog = store.urgeLogs.find((log) => log.id === urgeIdFromRoute)
    if (!urgeLog) {
      // 如果找不到，创建新的记录，但保留原有的 urgeId
      urgeLog = store.startIntervention(null, urgeIdFromRoute)
    }
  } else {
    // 如果没有干预ID，创建新的记录
    urgeLog = store.startIntervention(null)
  }

  // 如果从路由中传入了任务ID，自动关联到当前的冲动记录
  if (taskIdFromRoute && urgeLog) {
    // 直接更新 store 中的记录
    const logIndex = store.urgeLogs.findIndex((log) => log.id === urgeLog.id)
    if (logIndex !== -1) {
      store.urgeLogs[logIndex].taskId = taskIdFromRoute
    }
  }

  // 提供路由参数给子组件使用
  provide('getRouteParams', () => ({
    taskIdFromRoute,
    urgeIdFromRoute,
    urgeLogId: urgeLog?.id
  }))
})

const selectIntervention = (type: InterventionType) => {
  selectedType.value = type
  showSelection.value = false

  // 更新store中的干预类型
  if (urgeLog) {
    const logIndex = store.urgeLogs.findIndex((log) => log.id === urgeLog.id)
    if (logIndex !== -1) {
      store.urgeLogs[logIndex].assignedIntervention = type
    }
  }

  // 设置对应的组件
  const componentMap = {
    TIMER: TimerStep,
    BREATHE: BreatheStep,
    DUMP: DumpStep,
    EMOTION: EmotionStep
  }
  currentComponent.value = componentMap[type]
}

const selectRandom = () => {
  const interventionTypes: InterventionType[] = ['TIMER', 'BREATHE', 'DUMP', 'EMOTION']
  const randomType = interventionTypes[Math.floor(Math.random() * interventionTypes.length)]
  selectIntervention(randomType)
}

const cancelIntervention = () => {
  // 静默保存未完成的日志
  if (store.urgeLogs.length > 0) {
    store.urgeLogs[0].isCompleted = false
  }

  store.cancelIntervention()
  router.push('/')
}
</script>
