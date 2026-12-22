<template>
  <BaseSheet v-if="open" label="快速捕捉" title="记一条" @close="close">
    <form @submit.prevent="submit">
      <label for="capture-input" class="sr-only">要记下的事</label>
      <input
        id="capture-input"
        ref="inputRef"
        v-model="content"
        type="text"
        enterkeyhint="done"
        autocomplete="off"
        placeholder="想到什么，回车记下"
        class="field-input"
        :disabled="saving"
        @keydown.enter.prevent="submit"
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
  saving.value = true
  try {
    await store.captureToInbox(text)
    content.value = ''
    feedback.value = `已记下，收件箱 ${store.inboxCount} 条`
    await nextTick()
    inputRef.value?.focus()
  } catch (err) {
    error.value = (err as Error).message || '保存失败，请重试'
  } finally {
    saving.value = false
  }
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
