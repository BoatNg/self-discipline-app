<template>
  <!-- 全局兜底：任何保存超过一小会儿都有提示，网络慢时说清楚还在保存 -->
  <Transition name="save-status">
    <div
      v-if="phase !== 'idle'"
      class="save-status"
      :class="{ 'is-slow': phase === 'slow' }"
      role="status"
    >
      <span class="ripple" aria-hidden="true"><i></i><i></i></span>
      {{ phase === 'slow' ? '网络有点慢，还在保存' : '保存中' }}
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import { pendingWrites } from '@/utils/netActivity'

/** 很快就存好的不打扰 */
const SHOW_AFTER = 600
const SLOW_AFTER = 6000
/** 多步保存（先存事项再存项目）中间会短暂归零，别让提示闪一下 */
const GRACE = 200

const phase = ref<'idle' | 'saving' | 'slow'>('idle')
let active = false
let timers: ReturnType<typeof setTimeout>[] = []
let graceTimer: ReturnType<typeof setTimeout> | null = null

function clearGrace() {
  if (graceTimer) clearTimeout(graceTimer)
  graceTimer = null
}

function stop() {
  timers.forEach(clearTimeout)
  timers = []
  clearGrace()
  active = false
  phase.value = 'idle'
}

watch(
  pendingWrites,
  (count) => {
    if (count > 0) {
      clearGrace()
      if (active) return
      active = true
      timers = [
        setTimeout(() => (phase.value = 'saving'), SHOW_AFTER),
        setTimeout(() => (phase.value = 'slow'), SLOW_AFTER)
      ]
    } else if (active && !graceTimer) {
      graceTimer = setTimeout(stop, GRACE)
    }
  },
  { immediate: true }
)

onUnmounted(stop)
</script>

<style scoped>
/* 右上角：首页的日期、顶栏的标题、干预页的关闭都在左边，右边是空的 */
.save-status {
  @apply pointer-events-none fixed z-[66] flex items-center gap-2 rounded-full bg-white py-2 pl-3
         pr-4 text-[13px] font-medium text-primary-800;
  top: calc(env(safe-area-inset-top, 0px) + 10px);
  /* 宽屏时跟内容区（max-w-2xl）右边对齐 */
  right: max(16px, calc((100vw - 42rem) / 2 + 16px));
  box-shadow: 0 6px 20px rgba(17, 59, 47, 0.16);
}

.save-status.is-slow {
  @apply text-clay-600;
}

/* 一滴水落下，水波一圈圈散开 */
.ripple {
  @apply relative block h-3.5 w-3.5;
}

.ripple::before {
  content: '';
  @apply absolute inset-[4px] rounded-full bg-primary-500;
}

.is-slow .ripple::before {
  @apply bg-clay-400;
}

.ripple i {
  @apply absolute inset-0 rounded-full border-[1.5px] border-primary-400;
  animation: ripple 1.8s cubic-bezier(0.22, 0.61, 0.36, 1) infinite;
}

.is-slow .ripple i {
  @apply border-clay-300;
}

.ripple i:last-child {
  animation-delay: 0.9s;
}

@keyframes ripple {
  from {
    opacity: 0.9;
    transform: scale(0.3);
  }
  to {
    opacity: 0;
    transform: scale(1.5);
  }
}

.save-status-enter-active,
.save-status-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.3s cubic-bezier(0.22, 0.61, 0.36, 1);
}

.save-status-enter-from,
.save-status-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>
