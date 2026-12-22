<template>
  <div class="flex flex-col items-center px-5 py-10 text-center">
    <svg class="h-[104px] w-[152px]" viewBox="0 0 160 110" fill="none" aria-hidden="true">
      <!-- 三种空状态共用同一片水面，和全站的浪是一家 -->
      <path class="fill-primary-100" d="M0 64c20-10 36-10 54 0s34 10 54 0 32-8 52-2v48H0Z" />

      <template v-if="art === 'seed'">
        <path d="M80 78V44" class="stroke-primary-500" stroke-width="3" stroke-linecap="round" />
        <path d="M80 56c-11-9-22-7-26-2 6 7 17 9 26 2Z" class="fill-primary-400" />
        <path d="M80 64c10-10 21-9 26-5-5 7-16 10-26 5Z" class="fill-primary-300" />
      </template>

      <template v-else-if="art === 'clear'">
        <circle cx="80" cy="42" r="27" class="stroke-primary-200" stroke-width="2" />
        <circle cx="80" cy="42" r="18" class="fill-primary-600" />
        <path
          d="m71 42.5 6.5 6.5L90 36"
          class="stroke-white"
          stroke-width="4"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </template>

      <template v-else>
        <circle cx="112" cy="32" r="15" class="stroke-primary-200" stroke-width="2.5" />
        <circle cx="44" cy="24" r="2.5" class="fill-primary-200" />
        <circle cx="62" cy="42" r="1.8" class="fill-primary-200" />
      </template>

      <path class="fill-primary-200" d="M0 78c20-10 36-10 54 0s34 10 54 0 32-8 52-2v34H0Z" />
    </svg>

    <p class="mt-5 text-[17px] font-semibold text-calm-900">{{ title }}</p>
    <p v-if="hint" class="mt-1.5 max-w-[16em] text-[14px] leading-relaxed text-calm-500">
      {{ hint }}
    </p>
    <div v-if="$slots.default" class="mt-5"><slot /></div>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    /** seed 邀请开始，clear 做完了，calm 什么都没有 */
    art?: 'seed' | 'clear' | 'calm'
    title: string
    hint?: string
  }>(),
  { art: 'calm', hint: '' }
)
</script>
