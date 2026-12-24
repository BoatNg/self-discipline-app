<template>
  <BaseSheet :open="!!item" label="改跟进时间" @close="close">
    <p class="mb-3 text-[16px] text-calm-600">{{ lastContent }}</p>
    <DateTimePicker id="reschedule-time" v-model="value" aria-label="跟进时间" :disabled="saving" />
    <p v-if="error" class="mt-2 text-[14px] text-clay-600" role="alert">{{ error }}</p>
    <button
      type="button"
      class="btn-primary mt-4 min-h-[52px] w-full"
      :disabled="saving"
      :aria-busy="saving"
      @click="save"
    >
      {{ saving ? '保存中...' : '确定改期' }}
    </button>
  </BaseSheet>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useItemStore } from '@/stores/useItemStore'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import DateTimePicker from '@/components/ui/DateTimePicker.vue'
import { defaultScheduleTimestamp } from '@/utils/scheduleGroups'

const props = defineProps<{ itemId: string }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const store = useItemStore()
const item = computed(() => store.getItem(props.itemId))
const lastContent = ref('')
watch(
  item,
  (current) => {
    if (current) lastContent.value = current.content
  },
  { immediate: true }
)
const value = ref(defaultScheduleTimestamp())
const saving = ref(false)
const error = ref('')

watch(
  () => props.itemId,
  (id) => {
    const current = id ? store.getItem(id) : undefined
    value.value = current?.followUpAt ?? defaultScheduleTimestamp()
    error.value = ''
  },
  { immediate: true }
)

function close() {
  if (saving.value) return
  emit('close')
}

async function save() {
  if (saving.value) return
  const ts = value.value
  if (!Number.isFinite(ts)) {
    error.value = '请选择新的跟进时间'
    return
  }
  error.value = ''
  saving.value = true
  try {
    await store.rescheduleWaiting(props.itemId, ts)
    emit('close')
  } catch (err) {
    error.value = (err as Error).message || '保存失败，请重试'
  } finally {
    saving.value = false
  }
}
</script>
