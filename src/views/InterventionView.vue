<template>
  <div class="focus-screen">
    <button
      type="button"
      aria-label="退出干预"
      :aria-busy="leaving"
      :disabled="leaving"
      class="relative z-10 -ml-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-100 active:bg-primary-700"
      @click="cancelIntervention"
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>

    <div v-if="showSelection" class="mx-auto flex w-full max-w-md flex-1 flex-col">
      <h1 class="focus-title mt-4">选一个方式停下来</h1>

      <div class="mt-8 grid grid-cols-2 gap-3">
        <button
          v-for="intervention in interventions"
          :key="intervention.type"
          type="button"
          class="flex min-h-[128px] flex-col justify-between rounded-2xl bg-primary-700 p-4 text-left text-[18px] font-medium transition-colors duration-200 active:bg-primary-600"
          :disabled="selecting !== null"
          :aria-busy="selecting === intervention.type"
          @click="selectIntervention(intervention.type)"
        >
          <span class="text-primary-300">
            <svg
              v-if="intervention.icon === 'clock'"
              width="24"
              height="24"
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
              width="24"
              height="24"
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
              width="24"
              height="24"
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
              width="24"
              height="24"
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
          {{ intervention.title }}
        </button>
      </div>

      <button
        type="button"
        class="btn-invert-text mx-auto mt-4"
        :disabled="selecting !== null"
        @click="selectRandom"
      >
        随机选一个
      </button>
    </div>

    <div v-else class="mx-auto flex w-full max-w-md flex-1 flex-col">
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
import { notifyError } from '@/utils/notify'
import type { InterventionType } from '@/types'

const router = useRouter()
const route = useRoute()
const store = useUrgeStore()
const currentComponent = shallowRef()
const showSelection = ref(true)
const interventions = ref([
  {
    type: 'TIMER' as InterventionType,
    title: '等待',
    icon: 'clock'
  },
  {
    type: 'BREATHE' as InterventionType,
    title: '呼吸',
    icon: 'wind'
  },
  {
    type: 'DUMP' as InterventionType,
    title: '倾诉',
    icon: 'chat'
  },
  {
    type: 'EMOTION' as InterventionType,
    title: '说出情绪',
    icon: 'emotion'
  }
])

// 从路由查询参数中获取任务ID和干预ID
const taskIdFromRoute = route.query.taskId as string
const urgeIdFromRoute = route.query.urgeId as string

// 当前干预记录 ID（异步创建后写入，供子组件通过 inject 读取）
const activeUrgeLogId = ref<string | null>(null)

onMounted(async () => {
  try {
    let urgeLog
    if (urgeIdFromRoute) {
      urgeLog = store.urgeLogs.find((log) => log.id === urgeIdFromRoute)
    }
    if (!urgeLog) {
      // 没有可复用的记录时，创建一条新的冲动记录（不指定干预类型）
      urgeLog = await store.startIntervention(null, urgeIdFromRoute || undefined)
    } else {
      // 复用已创建的记录：确保进入干预态
      urgeLog = await store.startIntervention(null, urgeLog.id)
    }

    activeUrgeLogId.value = urgeLog.id

    // 如果从路由中传入了任务ID，自动关联到当前的冲动记录
    if (taskIdFromRoute) {
      await store.associateTask(urgeLog.id, taskIdFromRoute)
    }
  } catch (err) {
    notifyError(err, '创建冲动记录失败，请稍后重试')
  }
})

// 提供路由参数给子组件使用
provide('getRouteParams', () => ({
  taskIdFromRoute,
  urgeIdFromRoute,
  urgeLogId: activeUrgeLogId.value ?? urgeIdFromRoute ?? undefined
}))

/** 正在保存选中的干预方式；期间选择页保持可见，被点的卡片显示进度 */
const selecting = ref<InterventionType | null>(null)
const leaving = ref(false)

const selectIntervention = async (type: InterventionType) => {
  if (selecting.value) return

  // 先把干预类型写入云端，再切到对应步骤
  const logId = activeUrgeLogId.value ?? urgeIdFromRoute
  if (logId) {
    selecting.value = type
    try {
      await store.assignIntervention(logId, type)
    } catch (err) {
      notifyError(err, '保存干预方式失败，请稍后重试')
    } finally {
      selecting.value = null
    }
  }

  showSelection.value = false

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
  void selectIntervention(randomType)
}

const cancelIntervention = async () => {
  if (leaving.value) return
  leaving.value = true
  try {
    // 静默保存未完成的日志（已完成的会被改回未完成）
    await store.cancelIntervention()
  } catch (err) {
    notifyError(err, '退出干预失败，请稍后重试')
  }
  await router.push('/')
  leaving.value = false
}
</script>
