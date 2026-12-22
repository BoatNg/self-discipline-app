<template>
  <div class="flex flex-col items-center px-5 py-8 text-center">
    <img
      :src="artSrc"
      alt=""
      aria-hidden="true"
      draggable="false"
      class="pointer-events-none h-[112px] w-full max-w-[190px] select-none object-contain"
    />

    <p class="mt-3.5 text-[17px] font-semibold text-calm-900">{{ title }}</p>
    <p v-if="hint" class="mt-1.5 max-w-[16em] text-[14px] leading-relaxed text-calm-500">
      {{ hint }}
    </p>
    <div v-if="$slots.default" class="mt-5"><slot /></div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import seedArt from '@/assets/illustrations/empty-seed.svg'
import clearArt from '@/assets/illustrations/empty-clear.svg'
import calmArt from '@/assets/illustrations/empty-calm.svg'
import dreamArt from '@/assets/illustrations/empty-dream.svg'

type ArtName = 'seed' | 'clear' | 'calm' | 'dream'

const ART_SOURCES: Record<ArtName, string> = {
  seed: seedArt,
  clear: clearArt,
  calm: calmArt,
  dream: dreamArt
}

const props = withDefaults(
  defineProps<{
    /** seed 邀请开始，clear 做完了，calm 什么都没有，dream 以后再说 */
    art?: ArtName
    title: string
    hint?: string
  }>(),
  { art: 'calm', hint: '' }
)

const artSrc = computed(() => ART_SOURCES[props.art])
</script>
