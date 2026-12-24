<template>
  <Teleport to="body">
    <Transition name="sheet" :duration="transitionDuration">
      <div v-if="open" class="sheet-root">
        <div class="sheet-mask"></div>
        <!-- 只占键盘上方的可见区域，面板不会被输入法挡住 -->
        <div class="sheet-area" @click.self="closable && $emit('close')">
          <section
            ref="panelRef"
            role="dialog"
            aria-modal="true"
            :aria-label="label"
            class="sheet-panel sheet-motion-panel"
            :style="sheetStyle"
            @touchstart.passive="onTouchStart"
            @touchmove="onTouchMove"
            @touchend="onTouchEnd"
            @touchcancel="onTouchEnd"
          >
            <SheetGrabber v-if="closable" />
            <div v-if="title || closable" class="mb-4 flex items-start justify-between gap-3">
              <h2
                class="min-w-0 break-words pt-2 text-[20px] font-semibold leading-snug text-calm-900"
              >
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
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { toRef } from 'vue'
import SheetGrabber from '@/components/ui/SheetGrabber.vue'
import { getSheetTransitionDuration, useBottomSheet } from '@/composables/useBottomSheet'

const props = withDefaults(
  defineProps<{ label: string; title?: string; closable?: boolean; open?: boolean }>(),
  {
    title: undefined,
    closable: true,
    open: true
  }
)

const emit = defineEmits<{ close: [] }>()

const transitionDuration = getSheetTransitionDuration()

const { panelRef, sheetStyle, onTouchStart, onTouchMove, onTouchEnd } = useBottomSheet(
  () => {
    if (props.closable) emit('close')
  },
  toRef(props, 'open')
)
</script>

<style scoped>
.sheet-mask {
  @apply fixed inset-0 z-50 bg-calm-900/50;
}

.sheet-area {
  @apply fixed inset-x-0 z-50 flex items-end justify-center;
  top: var(--vv-top, 0px);
  height: var(--vv-height, 100dvh);
}

.sheet-panel {
  @apply w-full max-w-2xl touch-pan-y overflow-y-auto overscroll-contain rounded-t-2xl bg-white px-5 pt-3 text-calm-900;
  max-height: 92%;
  padding-bottom: var(--sheet-padding, calc(env(safe-area-inset-bottom, 0px) + 20px));
}
</style>
