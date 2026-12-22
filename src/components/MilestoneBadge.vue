<template>
  <!-- 做到了：水满，打勾 -->
  <span class="milestone-badge inline-flex shrink-0" :class="sizeClass" aria-hidden="true">
    <svg viewBox="0 0 64 64" fill="none" class="h-full w-full">
      <circle cx="32" cy="32" r="28" class="fill-primary-500" />
      <path
        d="M4.07 34C14 26 22 26 32 34S50 42 59.93 34A28 28 0 0 1 4.07 34Z"
        class="fill-primary-600"
      />
      <path
        d="m20.5 32.5 8 8 15.5-17"
        class="stroke-white"
        stroke-width="5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{ size?: 'sm' | 'md' | 'lg' | 'xl' }>(), { size: 'md' })

const sizeClass = computed(
  () => ({ sm: 'h-6 w-6', md: 'h-9 w-9', lg: 'h-14 w-14', xl: 'h-28 w-28' })[props.size]
)
</script>

<style scoped>
.milestone-badge {
  animation: badge-in 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes badge-in {
  from {
    opacity: 0;
    transform: scale(0.8);
  }
}
</style>
