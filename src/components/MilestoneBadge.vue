<template>
  <span
    class="milestone-badge inline-flex shrink-0 items-center justify-center"
    :class="[sizeClass, animated ? 'is-animated' : '']"
    aria-hidden="true"
  >
    <svg viewBox="0 0 64 64" fill="none" class="badge-svg h-full w-full overflow-visible">
      <g class="rays stroke-primary-300" stroke-width="1.5" stroke-linecap="round">
        <path d="M32 1.5v3.5" />
        <path d="M15 8.5l2.4 2.4" />
        <path d="M49 8.5l-2.4 2.4" />
        <path d="M5 28h3" />
        <path d="M56 28h3" />
      </g>

      <path d="M24 40 18 59l8-4 4 7 5-22Z" class="fill-primary-500" />
      <path d="M40 40 46 59l-8-4-4 7-5-22Z" class="fill-primary-400" />

      <circle cx="32" cy="28" r="23" class="fill-primary-100 stroke-primary-300" stroke-width="1.5" />
      <circle
        cx="32"
        cy="28"
        r="18.5"
        class="stroke-primary-200"
        stroke-width="1"
        stroke-dasharray="1.5 2.6"
      />
      <circle cx="32" cy="28" r="15" class="fill-primary-600" />
      <path
        d="m25 28.5 4.8 4.8L40 23"
        class="stroke-white"
        stroke-width="3"
        stroke-linecap="round"
        stroke-linejoin="round"
      />

      <g class="sparkle sparkle-1">
        <path
          d="M53 8l1.7 4.3L59 14l-4.3 1.7L53 20l-1.7-4.3L47 14l4.3-1.7Z"
          class="fill-clay-300"
        />
      </g>
      <g class="sparkle sparkle-2">
        <path
          d="M11 18l1.2 3 3 1.2-3 1.2L11 26.4l-1.2-3-3-1.2 3-1.2Z"
          class="fill-primary-300"
        />
      </g>
      <circle cx="55" cy="30" r="1.6" class="sparkle sparkle-3 fill-primary-300" />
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
    badge-pop 0.65s cubic-bezier(0.22, 1.3, 0.36, 1) both,
    badge-sway 4.8s ease-in-out 0.75s infinite;
}

.is-animated .rays {
  transform-box: fill-box;
  transform-origin: center;
  animation: rays-pulse 3s ease-in-out infinite;
}

.is-animated .sparkle {
  transform-box: fill-box;
  transform-origin: center;
  animation: twinkle 2.4s ease-in-out infinite;
}

.is-animated .sparkle-2 {
  animation-delay: 0.45s;
}

.is-animated .sparkle-3 {
  animation-delay: 0.9s;
}

@keyframes badge-pop {
  0% {
    opacity: 0;
    transform: scale(0.65) rotate(-8deg);
  }
  60% {
    opacity: 1;
    transform: scale(1.05) rotate(1.5deg);
  }
  100% {
    opacity: 1;
    transform: none;
  }
}

@keyframes badge-sway {
  0%,
  100% {
    transform: translateY(0) rotate(0deg);
  }
  50% {
    transform: translateY(-2px) rotate(1.5deg);
  }
}

@keyframes rays-pulse {
  0%,
  100% {
    opacity: 0.65;
    transform: scale(1);
  }
  50% {
    opacity: 1;
    transform: scale(1.06);
  }
}

@keyframes twinkle {
  0%,
  100% {
    opacity: 0.45;
    transform: scale(0.85);
  }
  50% {
    opacity: 1;
    transform: scale(1.08);
  }
}

@media (prefers-reduced-motion: reduce) {
  .is-animated .badge-svg,
  .is-animated .rays,
  .is-animated .sparkle {
    animation: none;
  }
}
</style>
