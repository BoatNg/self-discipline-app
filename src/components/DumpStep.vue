<template>
  <div class="flex min-h-[calc(100dvh-160px)] flex-col">
    <div class="mb-5">
      <p class="eyebrow">倾诉</p>
      <h2 class="mt-1.5 text-[20px] font-semibold tracking-tight text-calm-900">
        此刻，心里是什么感觉？
      </h2>
      <p class="mt-1 text-[12px] text-calm-500">写一句就好，也可以从选项里挑</p>
    </div>

    <div class="w-full max-w-md">
      <div
        class="rounded-2xl border border-calm-200 bg-white p-4 transition-colors focus-within:border-primary-400"
      >
        <textarea
          v-model="text"
          rows="3"
          maxlength="60"
          placeholder="比如：心里有点空，说不上来"
          class="w-full resize-none border-0 bg-transparent text-[16px] leading-relaxed text-calm-900 placeholder:text-calm-400 focus:outline-none"
        ></textarea>

        <div class="mt-2 flex items-center justify-between">
          <button
            @click="showPicker = true"
            class="flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1.5 text-[12px] font-medium text-primary-700 transition-colors hover:bg-primary-100"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M4 6h16M4 12h16M4 18h10" />
            </svg>
            从选项选择
          </button>
          <span class="text-[11px] tabular-nums text-calm-400">{{ text.length }}/60</span>
        </div>
      </div>

      <div v-if="recentInputs.length > 0" class="mt-4">
        <p class="mb-1.5 text-[11px] text-calm-400">最近</p>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="item in recentInputs"
            :key="item"
            @click="appendText(item)"
            class="max-w-full truncate rounded-full border border-calm-200 bg-white px-3 py-1.5 text-[12px] text-calm-600 transition-colors hover:border-primary-300 hover:text-primary-700"
          >
            {{ item }}
          </button>
        </div>
      </div>
    </div>

    <div
      class="mt-auto w-full max-w-md pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]"
    >
      <button :disabled="!canSubmit" @click="finish" class="btn-primary w-full">完成</button>
    </div>

    <!-- 选项选择抽屉 -->
    <Teleport to="body">
      <div
        v-if="showPicker"
        class="sheet-mask fixed inset-0 z-50 flex items-end justify-center bg-calm-900/40 sm:items-center sm:p-4"
        @click.self="showPicker = false"
      >
        <div
          class="sheet-panel flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white sm:rounded-2xl"
        >
          <div class="pt-3 sm:hidden">
            <div class="mx-auto h-1 w-10 rounded-full bg-calm-200"></div>
          </div>

          <div class="flex items-center justify-between px-5 pb-3 pt-4">
            <h3 class="text-[16px] font-semibold tracking-tight text-calm-900">选择描述</h3>
            <div class="flex items-center gap-1">
              <button
                @click="showManager = true"
                class="rounded-full px-2 py-1 text-[12px] text-calm-400 transition-colors hover:bg-calm-100 hover:text-calm-700"
              >
                管理
              </button>
              <button
                @click="showPicker = false"
                aria-label="关闭"
                class="-mr-2 flex h-9 w-9 items-center justify-center rounded-full text-calm-400 transition-colors hover:bg-calm-100 hover:text-calm-700"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  aria-hidden="true"
                >
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
          </div>

          <div class="min-h-0 flex-1 space-y-2 overflow-y-auto px-5 pb-3">
            <button
              v-for="option in store.dumpOptions"
              :key="option.id"
              @click="toggleOption(option.id)"
              class="flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-[14px] transition-colors duration-200"
              :class="
                selectedOptions.includes(option.id)
                  ? 'border-primary-400 bg-primary-50 text-primary-800'
                  : 'border-calm-200 bg-white text-calm-700 hover:border-calm-300 hover:bg-calm-50'
              "
            >
              <span
                class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"
                :class="
                  selectedOptions.includes(option.id)
                    ? 'border-primary-600 bg-primary-600 text-white'
                    : 'border-calm-300 text-transparent'
                "
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="3"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="m5 12 4 4L19 6" />
                </svg>
              </span>
              <span class="min-w-0 flex-1">{{ option.text }}</span>
            </button>
          </div>

          <div
            class="border-t border-calm-200 px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
          >
            <button @click="applySelection" :disabled="!selectedOptions.length" class="btn-primary w-full">
              {{ selectedOptions.length ? `使用这些描述（${selectedOptions.length}）` : '使用这些描述' }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- 管理弹窗 -->
    <DumpOptionsManager :is-open="showManager" @close="showManager = false" />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, inject } from 'vue'
import { useRouter } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import DumpOptionsManager from './DumpOptionsManager.vue'

const router = useRouter()
const store = useUrgeStore()

const getRouteParams = inject<() => any>('getRouteParams')
const text = ref('')
const selectedOptions = ref<string[]>([])
const showPicker = ref(false)
const showManager = ref(false)

const recentInputs = computed(() => store.recentDumpInputs.slice(0, 5))
const canSubmit = computed(() => text.value.trim().length > 0)

// 点「最近」是追加到输入框，不覆盖已写的内容
const appendText = (value: string) => {
  const current = text.value.trim()
  if (!current) {
    text.value = value.slice(0, 60)
    return
  }
  if (current.includes(value)) return
  text.value = `${current} | ${value}`.slice(0, 60)
}

const toggleOption = (optionId: string) => {
  const index = selectedOptions.value.indexOf(optionId)
  if (index === -1) {
    selectedOptions.value.push(optionId)
  } else {
    selectedOptions.value.splice(index, 1)
  }
}

// 把选中的选项文本填进输入框，已有内容用 | 连接
const applySelection = () => {
  const texts = selectedOptions.value
    .map((id) => store.dumpOptions.find((option) => option.id === id)?.text)
    .filter(Boolean) as string[]

  const parts = [text.value.trim(), ...texts].filter(Boolean)
  text.value = [...new Set(parts)].join(' | ').slice(0, 60)
  showPicker.value = false
}

const goToResult = () => {
  const routeParams = getRouteParams ? getRouteParams() : {}
  const taskIdFromRoute = routeParams.taskIdFromRoute
  const urgeLogId = routeParams.urgeLogId

  const query: Record<string, string> = {}
  if (taskIdFromRoute) query.taskId = taskIdFromRoute
  if (urgeLogId) query.urgeId = urgeLogId

  router.push({ path: '/result', query })
}

const finish = () => {
  const value = text.value.trim()
  if (!value) return

  store.setCognitiveTag(value)
  store.rememberDumpInput(value)
  store.markInterventionCompleted()
  goToResult()
}
</script>

<style scoped>
@keyframes sheet-up {
  from {
    opacity: 0;
    transform: translateY(28px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes mask-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.sheet-panel {
  animation: sheet-up 0.24s cubic-bezier(0.22, 0.61, 0.36, 1) both;
}

.sheet-mask {
  animation: mask-in 0.18s ease both;
}

@media (prefers-reduced-motion: reduce) {
  .sheet-panel,
  .sheet-mask {
    animation: none;
  }
}
</style>
