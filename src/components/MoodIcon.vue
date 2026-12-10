<template>
  <span class="select-none leading-none" :style="{ fontSize: `${size}px` }" aria-hidden="true">
    {{ ICONS[mood] ?? '' }}
  </span>
</template>

<script setup lang="ts">
import type { NianMood } from '@/types'

withDefaults(defineProps<{ mood: NianMood; size?: number }>(), {
  size: 18
})

// 不用人脸表情，用自然物与动作表达情绪
const ICONS: Record<NianMood, string> = {
  calm: '🍃',
  happy: '💃',
  gentle: '🌸',
  neutral: '⛅',
  anxious: '🌀',
  sad: '🌧️',
  angry: '🔥'
}
</script>
