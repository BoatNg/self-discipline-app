<template>
  <div class="flex flex-1 flex-col">
    <!-- 水面跟着呼吸：吸气涨，屏息停，呼气落 -->
    <WaterLevel :level="waterLevel" :duration="phaseDuration" />

    <div class="relative flex flex-1 flex-col items-center justify-center text-center">
      <transition name="phase-fade" mode="out-in">
        <p
          :key="isCompleted ? 'done' : breathePhase"
          class="text-[56px] font-semibold leading-none"
          aria-live="polite"
        >
          {{ isCompleted ? '好了' : breathePhase }}
        </p>
      </transition>
    </div>

    <div class="relative">
      <button v-if="isCompleted" type="button" class="btn-invert" @click="goToResult">完成</button>
      <button
        v-else
        type="button"
        class="btn-invert-text w-full"
        :disabled="skipping"
        :aria-busy="skipping"
        @click="skipBreathing"
      >
        跳过
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, inject } from 'vue'
import { useRouter } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { notifyError } from '@/utils/notify'
import WaterLevel from '@/components/WaterLevel.vue'

const router = useRouter()
const store = useUrgeStore()

// 从父组件注入的方法
const getRouteParams = inject<() => any>('getRouteParams')

const breathePhase = ref('吸气')
const breatheTimer = ref<ReturnType<typeof setTimeout> | null>(null)
const phaseTimer = ref<ReturnType<typeof setTimeout> | null>(null)
const isCompleted = ref(false)

const LOW_WATER = 0.24
const HIGH_WATER = 0.74
const waterLevel = ref(LOW_WATER)
const phaseDuration = ref(4000)

const startBreathing = () => {
  // 4-7-8 呼吸法：吸气4秒，屏息7秒，呼气8秒（共19秒/周期）
  const phases = [
    { name: '吸气', duration: 4000 },
    { name: '屏息', duration: 7000 },
    { name: '呼气', duration: 8000 }
  ]

  let currentPhaseIndex = 0

  const updatePhase = () => {
    const phase = phases[currentPhaseIndex]
    breathePhase.value = phase.name

    // 过渡时长跟着阶段走：吸气 4 秒涨满，屏息保持，呼气 8 秒落下
    waterLevel.value = phase.name === '呼气' ? LOW_WATER : HIGH_WATER
    phaseDuration.value = phase.duration

    // 完整的相位定时器
    phaseTimer.value = setTimeout(() => {
      currentPhaseIndex = (currentPhaseIndex + 1) % phases.length
      updatePhase()
    }, phase.duration)
  }

  updatePhase()

  // 总时长57秒 = 3个完整周期（3×19秒）
  breatheTimer.value = setTimeout(() => {
    if (phaseTimer.value) {
      clearTimeout(phaseTimer.value)
    }
    // 标记干预完成
    isCompleted.value = true
    void store.markInterventionCompleted().catch((err) => {
      notifyError(err, '保存干预状态失败，请稍后重试')
    })
  }, 57000)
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

const skipping = ref(false)

const skipBreathing = async () => {
  if (skipping.value) return
  skipping.value = true
  if (breatheTimer.value) {
    clearTimeout(breatheTimer.value)
  }
  if (phaseTimer.value) {
    clearTimeout(phaseTimer.value)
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
  // 先让圆以初始大小画出一帧，再进入吸气，否则首帧直接跳到最大值、过渡不会启动
  requestAnimationFrame(() => {
    requestAnimationFrame(() => startBreathing())
  })
})

onUnmounted(() => {
  if (breatheTimer.value) {
    clearTimeout(breatheTimer.value)
  }
  if (phaseTimer.value) {
    clearTimeout(phaseTimer.value)
  }
})
</script>

<style scoped>
.phase-fade-enter-active,
.phase-fade-leave-active {
  transition: opacity 0.35s ease;
}

.phase-fade-enter-from,
.phase-fade-leave-to {
  opacity: 0;
}
</style>
