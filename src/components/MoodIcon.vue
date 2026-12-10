<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="PATHS[mood]" />
  </svg>
</template>

<script setup lang="ts">
import type { NianMood } from '@/types'

withDefaults(defineProps<{ mood: NianMood; size?: number; strokeWidth?: number }>(), {
  size: 18,
  strokeWidth: 1.8
})

// 用一条曲线的走向表达情绪，避免 emoji 表情
const PATHS: Record<NianMood, string> = {
  calm: 'M2.5 11.5h4l1.8-2.2 2 4.4 1.8-2.2h5.4',
  happy: 'M2.5 14.6l4-3.2 2.8 1.8 4.2-5.2 4 1.6',
  neutral: 'M2.5 10.5h15',
  anxious: 'M2.5 11l2-4.6 1.8 8 2-6.2 1.8 4 1.6-2 1.6 1 1.8-3',
  sad: 'M2.5 7.4l4 2.6 2.8-1.6 4.2 5 4-1.4',
  angry: 'M2.5 13.6l2.6-6 2 4 2.4-6.6 2.2 4.4 2.3-2.2'
}
</script>
