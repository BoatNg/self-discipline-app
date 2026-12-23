<template>
  <div class="toast" :role="tone === 'error' ? 'alert' : 'status'">
    <span
      class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
      :class="tone === 'error' ? 'bg-clay-100 text-clay-600' : 'bg-primary-600 text-white'"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="3"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path :d="tone === 'error' ? 'M12 5v9M12 19v.01' : 'm5 12.5 4.5 4.5L19 7.5'" />
      </svg>
    </span>
    <p class="min-w-0 flex-1 break-words py-3">{{ message }}</p>
    <button
      v-if="actionLabel"
      type="button"
      class="-mr-1 flex min-h-[44px] shrink-0 items-center px-1.5 text-[14px] font-medium text-primary-700"
      @click="$emit('action')"
    >
      {{ actionLabel }}
    </button>
    <button
      type="button"
      aria-label="关闭提示"
      class="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-calm-500"
      @click="$emit('close')"
    >
      <svg
        width="18"
        height="18"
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
</template>

<script setup lang="ts">
defineProps<{ message: string; tone: 'success' | 'error'; actionLabel?: string }>()
defineEmits<{ close: []; action: [] }>()
</script>

<style scoped>
.toast {
  @apply pointer-events-auto flex min-h-[52px] w-full items-center gap-3 rounded-2xl bg-white px-4
         text-[15px] leading-snug text-calm-900;
  box-shadow: 0 8px 28px rgba(17, 59, 47, 0.22);
}
</style>
