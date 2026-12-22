<template>
  <Teleport to="body">
    <div class="sheet-mask" @click.self="closable && $emit('close')">
      <section role="dialog" aria-modal="true" :aria-label="label" class="sheet-panel">
        <div v-if="title || closable" class="mb-4 flex items-start justify-between gap-3">
          <h2 class="min-w-0 break-words pt-2 text-[20px] font-semibold leading-snug text-calm-900">
            {{ title ?? label }}
          </h2>
          <button
            v-if="closable"
            type="button"
            aria-label="关闭"
            class="-mr-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-calm-500 active:bg-calm-100"
            @click="$emit('close')"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <slot />
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ label: string; title?: string; closable?: boolean }>(), {
  title: undefined,
  closable: true
})

defineEmits<{ close: [] }>()
</script>

<style scoped>
.sheet-mask {
  @apply fixed inset-0 z-50 flex items-end justify-center bg-calm-900/50;
  animation: mask-in 0.18s ease both;
}

.sheet-panel {
  @apply w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white px-5 pt-3 text-calm-900;
  max-height: 88dvh;
  padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 20px);
  animation: sheet-up 0.24s cubic-bezier(0.22, 0.61, 0.36, 1) both;
}

@keyframes mask-in {
  from {
    opacity: 0;
  }
}

@keyframes sheet-up {
  from {
    transform: translateY(40px);
    opacity: 0;
  }
}
</style>
