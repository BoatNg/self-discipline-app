<template>
  <div class="flex flex-1 flex-col">
    <!-- 水位随剩余时间退下去 -->
    <WaterLevel :level="waterLevel" :duration="1000" />

    <div class="relative flex flex-1 flex-col items-center justify-center text-center">
      <p class="text-[72px] font-semibold leading-none tabular-nums" role="timer">
        {{ formattedTime }}
      </p>
      <p class="mt-5 text-[17px] text-primary-100">冲动会像海浪一样过去</p>
    </div>

    <div class="relative">
      <button v-if="isCompleted" type="button" class="btn-invert" @click="goToResult">完成</button>
      <button
        v-else
        type="button"
        class="btn-invert-text w-full"
        :disabled="skipping"
        :aria-busy="skipping"
        @click="skipTimer"
      >
        跳过
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, inject } from 'vue'
import { useRouter } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { notifyError } from '@/utils/notify'
import WaterLevel from '@/components/WaterLevel.vue'

const router = useRouter()
const store = useUrgeStore()

// 从父组件注入的方法
const getRouteParams = inject<() => any>('getRouteParams')

const totalTime = 3 * 60 // 3分钟
const startTime = ref(Date.now())
const elapsedTime = ref(0)
const timer = ref<ReturnType<typeof setInterval> | null>(null)
const isCompleted = ref(false)

const timeLeft = computed(() => {
  return Math.max(0, totalTime - elapsedTime.value)
})

const formattedTime = computed(() => {
  const minutes = Math.floor(timeLeft.value / 60)
  const seconds = timeLeft.value % 60
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
})

// 从大半屏退到底部只剩一点
const waterLevel = computed(() => 0.06 + 0.72 * (timeLeft.value / totalTime))

const updateElapsedTime = () => {
  elapsedTime.value = Math.floor((Date.now() - startTime.value) / 1000)
}

const startTimer = () => {
  updateElapsedTime()

  timer.value = setInterval(() => {
    updateElapsedTime()

    if (timeLeft.value <= 0) {
      clearInterval(timer.value!)

      // 提供物理反馈（如果设备支持）
      if ('vibrate' in navigator) {
        navigator.vibrate(200)
      }

      // 标记干预完成（写入云端失败时提示，但不阻塞计时结束）
      isCompleted.value = true
      void store.markInterventionCompleted().catch((err) => {
        notifyError(err, '保存干预状态失败，请稍后重试')
      })
    }
  }, 100)
}

// 页面可见性变化处理
const handleVisibilityChange = () => {
  if (!document.hidden) {
    // 页面重新可见时，更新已过去的时间
    updateElapsedTime()
  }
}

// 跳转到结果页面
const goToResult = () => {
  // 获取路由参数
  const routeParams = getRouteParams ? getRouteParams() : {}
  const taskIdFromRoute = routeParams.taskIdFromRoute
  const urgeLogId = routeParams.urgeLogId

  // 跳转到结果页面，传递任务ID和干预ID
  const query: Record<string, string> = {}
  if (taskIdFromRoute) query.taskId = taskIdFromRoute
  if (urgeLogId) query.urgeId = urgeLogId

  router.push({ path: '/result', query })
}

// 跳过等待
const skipping = ref(false)

const skipTimer = async () => {
  if (skipping.value) return
  skipping.value = true
  if (timer.value) {
    clearInterval(timer.value)
  }

  // 标记干预完成
  try {
    await store.markInterventionCompleted()
  } catch (err) {
    notifyError(err, '保存干预状态失败，请稍后重试')
  }
  // 直接跳转到结果页
  goToResult()
}

onMounted(() => {
  startTimer()

  // 监听页面可见性变化
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  if (timer.value) {
    clearInterval(timer.value)
  }

  // 移除事件监听
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>
