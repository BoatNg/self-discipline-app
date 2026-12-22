<template>
  <!-- 全屏水面：level 为水位（0~1），变化时按 duration 平滑升降 -->
  <div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
    <div
      class="water"
      :style="{
        transform: `translateY(${(1 - level) * 100}%)`,
        transitionDuration: `${duration}ms`
      }"
    >
      <svg
        v-for="layer in ['is-back', 'is-front']"
        :key="layer"
        class="crest"
        :class="layer"
        viewBox="0 0 800 40"
        preserveAspectRatio="none"
      >
        <path d="M0 20Q100 0 200 20T400 20T600 20T800 20V40H0Z" />
      </svg>
      <div class="h-full bg-primary-600"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ level: number; duration: number }>()
</script>

<style scoped>
.water {
  @apply relative h-full;
  transition-property: transform;
  transition-timing-function: linear;
}

.crest {
  @apply absolute left-0;
  width: 200%;
  height: 40px;
  bottom: calc(100% - 1px);
  animation: drift 9s linear infinite;
}

.crest.is-back {
  fill: theme('colors.primary.700');
  height: 56px;
  animation-duration: 14s;
  animation-direction: reverse;
}

.crest.is-front {
  fill: theme('colors.primary.600');
}

/* 路径每 400 个单位重复一次，平移一半正好无缝循环 */
@keyframes drift {
  to {
    transform: translateX(-50%);
  }
}
</style>
