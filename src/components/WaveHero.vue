<template>
  <!-- 通栏色块：抵消 App 主容器的内边距，一直铺到状态栏 -->
  <section class="wave-hero">
    <div class="wave-status-bar" aria-hidden="true"></div>
    <div class="px-5">
      <slot />
    </div>
    <svg
      class="wave"
      :style="{ height: `${waveHeight}px` }"
      :viewBox="`0 0 ${WAVE_WIDTH} ${WAVE_HEIGHT}`"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path v-for="layer in layers" :key="layer.fill" :class="layer.fill" :d="layer.path" />
    </svg>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { WAVE_HEIGHT, WAVE_WIDTH, buildWavePath, type WavePeak } from '@/utils/urgeWave'

const props = withDefaults(defineProps<{ peaks: WavePeak[]; waveHeight?: number }>(), {
  waveHeight: 120
})

// 单个浪峰的宽度（占画面宽度的比例）
const SPREAD = 0.07

const LAYERS = [
  { fill: 'fill-primary-700', base: 34, amplitude: 78, shift: -0.02 },
  { fill: 'fill-primary-500', base: 22, amplitude: 56, shift: 0 },
  { fill: 'fill-calm-50', base: 10, amplitude: 34, shift: 0.02 }
]

const layers = computed(() =>
  LAYERS.map((layer) => ({
    fill: layer.fill,
    path: buildWavePath(props.peaks, layer, SPREAD)
  }))
)
</script>

<style scoped>
.wave-hero {
  @apply -mx-5 overflow-hidden bg-primary-800 text-white;
  margin-top: calc(-1rem - var(--hero-inset, 0px));
  padding-top: calc(var(--hero-inset, 0px) + 24px);
}

/* 向下滚动后，状态栏背后仍保持深色 */
.wave-status-bar {
  @apply fixed inset-x-0 top-0 z-10 bg-primary-800;
  height: var(--hero-inset, 0px);
}

.wave {
  @apply block w-full;
  margin-bottom: -1px;
  transform-origin: bottom;
  animation: wave-settle 1.4s cubic-bezier(0.22, 0.61, 0.36, 1) both;
}

@keyframes wave-settle {
  from {
    transform: scaleY(1.35);
  }
  to {
    transform: none;
  }
}
</style>
