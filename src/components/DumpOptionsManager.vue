<template>
  <Teleport to="body">
    <div
      v-if="isOpen"
      class="sheet-mask fixed inset-0 z-50 flex items-end justify-center bg-calm-900/40 sm:items-center sm:p-4"
      @click.self="closeModal"
    >
      <div
        class="sheet-panel flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white sm:rounded-2xl"
      >
        <div class="pt-3 sm:hidden">
          <div class="mx-auto h-1 w-10 rounded-full bg-calm-200"></div>
        </div>

        <!-- 标题 -->
        <div class="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
          <div>
            <h3 class="text-[16px] font-semibold tracking-tight text-calm-900">倾诉选项</h3>
            <p class="mt-0.5 text-[12px] text-calm-400">
              {{ store.dumpOptions.length }} 个 · 点选项可修改
            </p>
          </div>
          <button
            @click="closeModal"
            aria-label="关闭"
            class="-mr-2 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-calm-400 transition-colors hover:bg-calm-100 hover:text-calm-700"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <!-- 选项列表 -->
        <ul class="min-h-0 flex-1 overflow-y-auto px-5 pb-3">
          <li
            v-for="option in store.dumpOptions"
            :key="option.id"
            class="flex min-h-[48px] items-center gap-2 border-b border-calm-100 last:border-b-0"
          >
            <template v-if="pendingDeleteId === option.id">
              <span class="min-w-0 flex-1 truncate text-[14px] text-calm-400 line-through">
                {{ option.text }}
              </span>
              <button
                @click="pendingDeleteId = null"
                class="h-8 rounded-full px-3 text-[12px] text-calm-500 transition-colors hover:bg-calm-100"
              >
                取消
              </button>
              <button
                @click="confirmDelete(option.id)"
                class="h-8 rounded-full bg-clay-500 px-3 text-[12px] font-medium text-white transition-colors hover:bg-clay-600"
              >
                删除
              </button>
            </template>
            <template v-else>
              <button
                @click="startEdit(option)"
                class="min-w-0 flex-1 truncate py-3 text-left text-[14px] transition-colors"
                :class="
                  editingOption?.id === option.id
                    ? 'font-medium text-primary-700'
                    : 'text-calm-800 hover:text-calm-900'
                "
              >
                {{ option.text }}
              </button>
              <button
                @click="startDelete(option)"
                :aria-label="`删除「${option.text}」`"
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-calm-300 transition-colors hover:bg-clay-50 hover:text-clay-500"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                </svg>
              </button>
            </template>
          </li>

          <li
            v-if="store.dumpOptions.length === 0"
            class="rounded-xl border border-dashed border-calm-300 px-4 py-6 text-center text-[13px] text-calm-400"
          >
            还没有选项，在下面加一个吧
          </li>
        </ul>

        <!-- 添加 / 编辑 -->
        <div
          class="border-t border-calm-200 bg-calm-50 px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
        >
          <p v-if="editingOption" class="mb-2 flex items-center justify-between text-[12px] text-calm-500">
            <span class="truncate">正在修改「{{ editingOption.text }}」</span>
            <button @click="cancelEdit" class="shrink-0 pl-2 text-calm-400 hover:text-calm-700">
              取消修改
            </button>
          </p>
          <form @submit.prevent="handleSubmit" class="flex items-center gap-2">
            <input
              ref="inputEl"
              v-model="currentText"
              type="text"
              :placeholder="editingOption ? '新的内容' : '添加一个场景，如：睡前'"
              class="h-11 min-w-0 flex-1 rounded-full border border-calm-200 bg-white px-4 text-[14px] text-calm-900 placeholder:text-calm-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
            <button
              type="submit"
              :disabled="!currentText.trim()"
              class="h-11 shrink-0 rounded-full bg-primary-600 px-5 text-[14px] font-medium text-white transition-colors hover:bg-primary-700 disabled:bg-calm-300"
            >
              {{ editingOption ? '保存' : '添加' }}
            </button>
          </form>

          <div class="mt-2 flex justify-center">
            <template v-if="confirmingReset">
              <span class="flex items-center gap-2 text-[12px] text-calm-500">
                自定义的选项会被清空，确定？
                <button @click="confirmingReset = false" class="px-1 text-calm-400 hover:text-calm-700">
                  取消
                </button>
                <button @click="confirmReset" class="px-1 font-medium text-clay-500 hover:text-clay-600">
                  恢复
                </button>
              </span>
            </template>
            <button
              v-else
              @click="confirmingReset = true"
              class="min-h-[32px] px-2 text-[12px] text-calm-400 transition-colors hover:text-calm-700"
            >
              恢复默认选项
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { useUrgeStore } from '@/stores/useUrgeStore'
import type { DumpOption } from '@/types'

interface Props {
  isOpen: boolean
}

interface Emits {
  (e: 'close'): void
}

defineProps<Props>()
const emit = defineEmits<Emits>()
const store = useUrgeStore()

const currentText = ref('')
const editingOption = ref<DumpOption | null>(null)
const pendingDeleteId = ref<string | null>(null)
const confirmingReset = ref(false)
const inputEl = ref<HTMLInputElement | null>(null)

const resetForm = () => {
  currentText.value = ''
  editingOption.value = null
  pendingDeleteId.value = null
  confirmingReset.value = false
}

const closeModal = () => {
  emit('close')
  resetForm()
}

const startEdit = (option: DumpOption) => {
  pendingDeleteId.value = null
  editingOption.value = option
  currentText.value = option.text
  nextTick(() => inputEl.value?.focus())
}

const cancelEdit = () => {
  editingOption.value = null
  currentText.value = ''
}

const startDelete = (option: DumpOption) => {
  if (editingOption.value?.id === option.id) cancelEdit()
  pendingDeleteId.value = option.id
}

const confirmDelete = (id: string) => {
  store.deleteDumpOption(id)
  pendingDeleteId.value = null
}

const confirmReset = () => {
  store.resetDumpOptions()
  resetForm()
}

const handleSubmit = () => {
  const text = currentText.value.trim()
  if (!text) return

  if (editingOption.value) {
    store.editDumpOption(editingOption.value.id, text)
  } else {
    store.addDumpOption(text)
  }

  currentText.value = ''
  editingOption.value = null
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
