<template>
  <div
    class="flex flex-col items-center  min-h-[calc(100vh-140px)] px-4 "
  >
    <!-- 标题区域 -->
    <div class="mb-6 text-center">
      <p class="eyebrow">呼吸</p>
      <h2 class="mt-1.5 text-[22px] font-semibold tracking-tight text-calm-900">跟着呼吸</h2>
      <p class="mt-1 text-[13px] text-calm-500">专注当下，感受呼吸节奏</p>
    </div>

    <!-- 呼吸阶段显示 -->
    <div class="relative w-full max-w-md">
      <!-- 背景装饰 -->
      <div
        class="absolute inset-0 -z-10 rounded-2xl bg-primary-50/50"
      ></div>

      <!-- 阶段显示 -->
      <div class="text-center py-2 px-6">
        <!-- 呼吸圆环：只留一个圆，随 4-7-8 节奏缓慢放大 / 收缩 -->
        <div class="relative mx-auto mb-8 flex h-64 w-64 items-center justify-center">
          <div
            class="absolute h-44 w-44 rounded-full bg-primary-300/20 blur-3xl transition-transform ease-linear"
            :style="{
              transform: `scale(${phaseScale})`,
              transitionDuration: `${phaseDuration}ms`
            }"
          ></div>
          <div
            class="relative h-40 w-40 rounded-full border border-primary-200/70 transition-transform ease-linear"
            :style="{
              transform: `scale(${phaseScale})`,
              transitionDuration: `${phaseDuration}ms`,
              background:
                'radial-gradient(120% 120% at 32% 26%, #f8fdfa 0%, #e2f2ea 50%, #c3e4d5 100%)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,.85), 0 12px 32px rgba(47,143,115,.10)'
            }"
          ></div>
          <div class="absolute flex flex-col items-center">
            <transition name="phase-fade" mode="out-in">
              <div v-if="!isCompleted" :key="breathePhase" class="flex flex-col items-center">
                <span class="text-[19px] font-semibold tracking-[0.1em] text-primary-800">
                  {{ breathePhase }}
                </span>
                <span class="mt-1.5 text-[12px] text-primary-600/80">{{ phaseHint }}</span>
              </div>
              <span v-else key="done" class="text-[15px] font-semibold text-primary-700">
                完成
              </span>
            </transition>
          </div>
        </div>

        <!-- 进度指示器 -->
        <div class="mt-6">
          <div class="flex justify-center space-x-2">
            <div
              v-for="(phase, index) in ['吸气', '屏息', '呼气']"
              :key="index"
              class="h-2.5 w-2.5 rounded-full transition-all duration-500"
              :class="
                breathePhase === phase
                  ? 'bg-primary-500 scale-125'
                  : phaseIndex === index
                    ? 'bg-primary-300'
                    : 'bg-calm-200'
              "
            ></div>
          </div>
        </div>
      </div>
    </div>

    <!-- 提示文字 - 更靠近主内容 -->
    <div class=" mb-6 max-w-md text-center px-4">
      <div class="rounded-2xl border border-calm-200 bg-white p-5">
        <p class="mb-2 text-[14px] font-medium text-calm-700">不用数数</p>
        <p class="text-[13px] leading-relaxed text-calm-500">跟着圆的起伏呼吸就好，慢一点也没关系。</p>
      </div>
    </div>

    <!-- 跳过按钮（呼吸练习结束前显示） -->
    <button v-if="!isCompleted" @click="skipBreathing" class="intervention-skip-btn">
      跳过呼吸练习
    </button>

    <!-- 完成按钮（呼吸练习结束后显示） -->
    <button v-if="isCompleted" @click="goToResult" class="btn-primary w-full max-w-md">完成</button>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, inject } from 'vue'
import { useRouter } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'

const router = useRouter()
const store = useUrgeStore()

// 从父组件注入的方法
const getRouteParams = inject<() => any>('getRouteParams')

const breathePhase = ref('吸气')
const phaseIndex = ref(0)
const countdown = ref(3)
const breatheTimer = ref<ReturnType<typeof setTimeout> | null>(null)
const phaseTimer = ref<ReturnType<typeof setTimeout> | null>(null)
const isCompleted = ref(false)

const phaseHint = computed(() => {
  if (breathePhase.value === '吸气') return '慢慢吸气'
  if (breathePhase.value === '屏息') return '轻轻停住'
  return '缓缓呼出'
})
// 呼吸圆环的缩放：吸气放大、屏息保持、呼气缩小
const phaseScale = ref(1)
const phaseDuration = ref(4000)

const startBreathing = () => {
    // 4-7-8 呼吸法：吸气4秒，屏息7秒，呼气8秒（共19秒/周期）
    const phases = [
      { name: '吸气', duration: 4000 },
      { name: '屏息', duration: 7000 },
      { name: '呼气', duration: 8000 },
    ]

    let currentPhaseIndex = 0

    const updatePhase = () => {
      const phase = phases[currentPhaseIndex]
      breathePhase.value = phase.name
      phaseIndex.value = currentPhaseIndex

      // 用 transition 的时长跟着阶段走：吸气 4s 放大、屏息保持、呼气 8s 收回
      if (phase.name === '吸气') {
        phaseScale.value = 1.55
        phaseDuration.value = phase.duration
      } else if (phase.name === '屏息') {
        // 屏息阶段也缓慢舒展一点，避免长时间完全静止
        phaseScale.value = 1.553
        phaseDuration.value = phase.duration
      } else {
        phaseScale.value = 1
        phaseDuration.value = phase.duration
      }

      // 更新倒计时
      const totalSeconds = Math.ceil(phase.duration / 1000)
      let secondsLeft = totalSeconds

      // 清除之前的倒计时
      if (phaseTimer.value) {
        clearTimeout(phaseTimer.value)
      }

      // 更新倒计时显示
      const updateCountdown = () => {
        countdown.value = secondsLeft
        secondsLeft--

        if (secondsLeft >= 0) {
          phaseTimer.value = setTimeout(updateCountdown, 1000)
        }
      }

      updateCountdown()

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
      store.markInterventionCompleted()
      isCompleted.value = true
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

const skipBreathing = () => {
  if (breatheTimer.value) {
    clearTimeout(breatheTimer.value)
  }
  if (phaseTimer.value) {
    clearTimeout(phaseTimer.value)
  }
  // 标记干预完成
  store.markInterventionCompleted()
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
/* emoji切换动画 - 快速过渡 */
.emoji-fade-enter-active,
.emoji-fade-leave-active {
  transition:
    opacity 0.3s ease,
    transform 0.3s ease;
}

.emoji-fade-enter-from {
  opacity: 0;
  transform: scale(0.8) translateY(10px);
}

.emoji-fade-leave-to {
  opacity: 0;
  transform: scale(1.2) translateY(-10px);
}

/* 倒计时数字过渡效果 */
.countdown-transition {
  transition: all 0.2s ease;
}

.phase-fade-enter-from {
  opacity: 0;
  transform: translateY(15px) scale(0.95);
}

.phase-fade-leave-to {
  opacity: 0;
  transform: translateY(-15px) scale(0.95);
}

/* emoji脉搏动画 - 仅在呼吸过程中 */
.animate-emoji-pulse {
  animation: emoji-pulse 19s ease-in-out infinite;
}

@keyframes emoji-pulse {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.03);
  }
}

/* 倒计时数字动画 */
.countdown-pulse {
  animation: countdown-pulse 1s ease-in-out;
}

@keyframes countdown-pulse {
  0% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.2);
  }
  100% {
    transform: scale(1);
  }
}

/* 呼吸节奏指示器动画 */
.breathe-indicator {
  animation: breathe-indicator 19s ease-in-out infinite;
}

@keyframes breathe-indicator {
  0%,
  100% {
    transform: scale(1);
    opacity: 0.6;
  }
  33% {
    transform: scale(1.1);
    opacity: 1;
  }
  66% {
    transform: scale(1);
    opacity: 0.8;
  }
}

/* 增强阴影效果 */
.shadow-soft {
  box-shadow:
    0 4px 20px rgba(0, 0, 0, 0.06),
    0 1px 4px rgba(0, 0, 0, 0.08);
}

/* 圆角增强 */
.rounded-3xl {
  border-radius: 1.5rem;
}

/* 鼠标悬停效果 */
.hover-scale {
  transition: transform 0.3s ease;
}

.hover-scale:hover {
  transform: scale(1.02);
}

/* 模糊背景效果 */
.backdrop-blur-sm {
  backdrop-filter: blur(8px);
}

.phase-fade-enter-active,
.phase-fade-leave-active {
  transition:
    opacity 0.45s ease,
    transform 0.45s ease;
}

.phase-fade-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.phase-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
