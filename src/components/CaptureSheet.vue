<template>
  <BaseSheet :open="open" label="快速捕捉" title="记一条" @close="close">
    <form @submit.prevent="submit">
      <label for="capture-input" class="sr-only">要记下的事</label>
      <input
        id="capture-input"
        ref="inputRef"
        v-model="content"
        type="text"
        enterkeyhint="send"
        autocomplete="off"
        placeholder="想到什么，回车记下"
        class="field-input"
        :aria-busy="saving"
        @keydown="onInputKeydown"
      />
      <div class="mt-2 min-h-[24px] text-[14px]">
        <p v-if="error" class="text-clay-600" role="alert">{{ error }}</p>
        <p v-else-if="feedback" class="text-primary-700" role="status">{{ feedback }}</p>
      </div>
    </form>
  </BaseSheet>
</template>

<script setup lang="ts">
import { nextTick, ref, watch, onMounted, onUnmounted } from 'vue'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import { useItemStore } from '@/stores/useItemStore'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const store = useItemStore()
const inputRef = ref<HTMLInputElement | null>(null)
const content = ref('')
const saving = ref(false)
const error = ref('')
const feedback = ref('')

function close() {
  emit('close')
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      error.value = ''
      feedback.value = ''
      await nextTick()
      inputRef.value?.focus()
    } else {
      content.value = ''
      error.value = ''
      feedback.value = ''
    }
  }
)

async function submit() {
  const text = content.value.trim()
  if (!text || saving.value) return
  error.value = ''
  feedback.value = ''
  const snapshot = content.value
  // 立即清空：保存期间就能接着打下一条，不必等云端返回
  content.value = ''
  saving.value = true
  try {
    await store.captureToInbox(text)
    feedback.value = `已记下，收件箱 ${store.inboxCount} 条`
    await nextTick()
    // 全程不禁用输入框（disabled 会强制失焦并收起输入法）；仅兜底确保焦点还在
    if (props.open && document.activeElement !== inputRef.value) inputRef.value?.focus()
  } catch (err) {
    error.value = (err as Error).message || '保存失败，请重试'
    // 保存失败把原文还回去；若期间已经打了新内容，则保留新内容
    if (!content.value) content.value = snapshot
  } finally {
    saving.value = false
  }
}

function onInputKeydown(event: KeyboardEvent) {
  if (event.key !== 'Enter') return
  // 输入法组词时回车是确认候选词（isComposing / keyCode 229），不能当作保存
  if (event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  void submit()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open) {
    event.stopPropagation()
    close()
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>
