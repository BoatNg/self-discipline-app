<template>
  <!-- 切换页面时顶部的一道水线；很快就能打开的页面不显示，避免闪一下 -->
  <Transition name="tide">
    <div v-if="visible" class="tide" role="status">
      <span class="sr-only">正在加载页面</span>
      <svg viewBox="0 0 780 12" preserveAspectRatio="none" aria-hidden="true">
        <path class="is-back" d="M0 6q32.5-8 65 0t65 0 65 0 65 0 65 0 65 0 65 0 65 0 65 0 65 0 65 0 65 0" />
        <path class="is-front" d="M0 6q48.75 7 97.5 0t97.5 0 97.5 0 97.5 0 97.5 0 97.5 0 97.5 0 97.5 0" />
      </svg>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { notifyError } from '@/utils/notify'

const SHOW_DELAY = 180

const router = useRouter()
const visible = ref(false)
let timer: ReturnType<typeof setTimeout> | null = null

function stop() {
  if (timer) clearTimeout(timer)
  timer = null
  visible.value = false
}

const removeHooks = [
  router.beforeEach(() => {
    if (!timer) timer = setTimeout(() => (visible.value = true), SHOW_DELAY)
  }),
  router.afterEach(stop),
  router.onError(() => {
    stop()
    notifyError(null, '页面没加载出来，检查网络后再试')
  })
]

onUnmounted(() => {
  stop()
  removeHooks.forEach((remove) => remove())
})
</script>

<style scoped>
.tide {
  @apply pointer-events-none fixed inset-x-0 z-[65] overflow-hidden;
  top: env(safe-area-inset-top, 0px);
  height: 12px;
}

.tide svg {
  @apply block h-full;
  width: 200%;
}

.tide path {
  fill: none;
  stroke-linecap: round;
  vector-effect: non-scaling-stroke;
  animation: tide-flow 1.6s linear infinite;
}

.tide .is-back {
  stroke: theme('colors.primary.400');
  stroke-width: 2;
  animation-duration: 2.6s;
}

.tide .is-front {
  stroke: theme('colors.primary.100');
  stroke-width: 2.5;
}

/* 两条波的周期都能整除 390，平移 390 正好无缝循环 */
@keyframes tide-flow {
  from {
    transform: translateX(-390px);
  }
}

.tide-enter-active,
.tide-leave-active {
  transition: opacity 0.25s ease;
}

.tide-enter-from,
.tide-leave-to {
  opacity: 0;
}
</style>
