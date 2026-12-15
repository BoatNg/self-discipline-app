<template>
  <span
    class="comfort-badge inline-flex shrink-0 items-center justify-center"
    :class="[sizeClass, animated ? 'is-animated' : '']"
    aria-hidden="true"
  >
    <svg viewBox="0 0 64 64" fill="none" class="badge-svg h-full w-full overflow-visible">
      <g class="ripple">
        <circle cx="32" cy="29" r="23" class="fill-primary-50 stroke-primary-200" stroke-width="1.5" />
        <circle
          cx="32"
          cy="29"
          r="18.5"
          class="stroke-primary-200/80"
          stroke-width="1"
          stroke-dasharray="1.5 2.8"
        />
      </g>

      <circle cx="32" cy="29" r="14.5" class="fill-white stroke-calm-200" stroke-width="1" />

      <g class="sprout">
        <ellipse cx="32" cy="41.5" rx="7.2" ry="2.1" class="fill-primary-100" />
        <path
          d="M32 40.5V26.5"
          class="stroke-primary-500"
          stroke-width="2.2"
          stroke-linecap="round"
        />
        <path
          d="M32 29c-5.2-3.8-10.1-3-13.1-.3 3.7 3 8.6 3.4 13.1 1.2Z"
          class="fill-primary-400"
        />
        <path
          d="M32 33.6c4.8-3.7 9.4-3.6 12.3-1.2-3.2 3-7.4 4.2-12.3 2.8Z"
          class="fill-primary-300"
        />
      </g>

      <g class="sparkle sparkle-1">
        <path
          d="M51 11l1.4 3.5 3.6 1.4-3.6 1.4L51 21l-1.4-3.7L46 15.9l3.6-1.4Z"
          class="fill-clay-200"
        />
      </g>
      <circle cx="12" cy="17" r="1.5" class="sparkle sparkle-2 fill-primary-300" />
    </svg>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    size?: 'sm' | 'md' | 'lg' | 'xl'
    animated?: boolean
  }>(),
  {
    size: 'md',
    animated: true
  }
)

const sizeClass = computed(() => {
  switch (props.size) {
    case 'sm':
      return 'h-6 w-6'
    case 'md':
      return 'h-9 w-9'
    case 'lg':
      return 'h-14 w-14'
    case 'xl':
      return 'h-[72px] w-[72px]'
  }
})
</script>

<style scoped>
.badge-svg {
  overflow: visible;
}

.is-animated .badge-svg {
  animation:
    comfort-in 0.7s cubic-bezier(0.22, 1, 0.36, 1) both,
    comfort-float 6s ease-in-out 0.8s infinite;
}

.is-animated .ripple {
  transform-box: fill-box;
  transform-origin: center;
  animation: comfort-breathe 5s ease-in-out infinite;
}

.is-animated .sprout {
  transform-box: fill-box;
  transform-origin: 50% 92%;
  animation: sprout-sway 5.2s ease-in-out infinite;
}

.is-animated .sparkle {
  transform-box: fill-box;
  transform-origin: center;
  animation: comfort-twinkle 3.6s ease-in-out infinite;
}

.is-animated .sparkle-2 {
  animation-delay: 1.2s;
}

@keyframes comfort-in {
  from {
    opacity: 0;
    transform: scale(0.86);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes comfort-float {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-2px);
  }
}

@keyframes comfort-breathe {
  0%,
  100% {
    opacity: 0.72;
    transform: scale(1);
  }
  50% {
    opacity: 1;
    transform: scale(1.035);
  }
}

@keyframes sprout-sway {
  0%,
  100% {
    transform: rotate(-1.6deg);
  }
  50% {
    transform: rotate(1.8deg);
  }
}

@keyframes comfort-twinkle {
  0%,
  100% {
    opacity: 0.35;
    transform: scale(0.82);
  }
  50% {
    opacity: 0.95;
    transform: scale(1.04);
  }
}

@media (prefers-reduced-motion: reduce) {
  .is-animated .badge-svg,
  .is-animated .ripple,
  .is-animated .sprout,
  .is-animated .sparkle {
    animation: none;
  }
}
</style>
