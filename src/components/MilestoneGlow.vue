<template>
  <div
    class="milestone-glow pointer-events-none absolute inset-0 overflow-hidden"
    :class="[`align-${align}`, `tone-${tone}`, { 'is-fallback': !ok }]"
    aria-hidden="true"
  >
    <canvas v-show="ok" ref="canvas" class="milestone-canvas"></canvas>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { createMilestoneGlow } from '@/utils/milestoneGlow'
import type { MilestoneGlowHandle } from '@/utils/milestoneGlow'

const props = withDefaults(
  defineProps<{
    align?: 'left' | 'center'
    intensity?: number
    tone?: 'celebrate' | 'comfort'
  }>(),
  {
    align: 'left',
    intensity: 1,
    tone: 'celebrate'
  }
)

const canvas = ref<HTMLCanvasElement>()
const ok = ref(true)
let handle: MilestoneGlowHandle | null = null

onMounted(() => {
  if (!canvas.value) return
  handle = createMilestoneGlow(canvas.value, {
    align: props.align,
    intensity: props.intensity,
    tone: props.tone
  })
  if (!handle) ok.value = false
})

onBeforeUnmount(() => {
  handle?.destroy()
  handle = null
})
</script>

<style scoped>
.milestone-canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.milestone-glow.is-fallback.align-left {
  background:
    radial-gradient(60% 130% at 16% 50%, rgba(86, 175, 147, 0.26), transparent 62%),
    radial-gradient(48% 110% at 78% 55%, rgba(211, 161, 132, 0.14), transparent 68%);
}

.milestone-glow.is-fallback.align-center {
  background:
    radial-gradient(58% 68% at 50% 44%, rgba(86, 175, 147, 0.26), transparent 64%),
    radial-gradient(42% 50% at 64% 64%, rgba(211, 161, 132, 0.12), transparent 70%);
}

/* 安慰模式：更淡的雾绿 + 一点沙色，不做庆祝感 */
.milestone-glow.is-fallback.tone-comfort.align-left {
  background:
    radial-gradient(58% 120% at 16% 50%, rgba(138, 203, 180, 0.2), transparent 66%),
    radial-gradient(44% 95% at 78% 55%, rgba(152, 160, 155, 0.13), transparent 72%);
}

.milestone-glow.is-fallback.tone-comfort.align-center {
  background:
    radial-gradient(56% 62% at 50% 44%, rgba(138, 203, 180, 0.2), transparent 68%),
    radial-gradient(42% 48% at 64% 64%, rgba(152, 160, 155, 0.12), transparent 74%);
}
</style>
