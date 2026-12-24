<template>
  <BaseSheet
    :open="!!project"
    label="项目下一个动作"
    :title="`「${lastTitle}」的下一个动作是什么？`"
    :closable="false"
  >
    <form class="space-y-3" @submit.prevent="saveNext">
      <input
        id="followup-next-content"
        v-model="content"
        type="text"
        autocomplete="off"
        aria-label="下一个具体动作"
        placeholder="例如：准备贷款资料"
        class="field-input"
        :disabled="saving"
      />
      <DateTimePicker
        id="followup-next-time"
        v-model="scheduleValue"
        aria-label="下一个动作的时间"
        :disabled="saving"
      />
      <p v-if="error" class="text-[14px] text-clay-600" role="alert">{{ error }}</p>
      <button
        type="submit"
        class="btn-primary min-h-[52px] w-full"
        :disabled="saving || !canSaveNext"
        :aria-busy="savingAction === 'next'"
      >
        {{ saving ? '保存中...' : '保存' }}
      </button>
    </form>

    <div class="mt-2 grid grid-cols-2 gap-2">
      <button
        type="button"
        class="btn-secondary"
        :disabled="saving"
        :aria-busy="savingAction === 'finish'"
        @click="finishProject"
      >
        项目已完成
      </button>
      <button
        type="button"
        class="btn-secondary"
        :disabled="saving"
        :aria-busy="savingAction === 'stall'"
        @click="stallProject"
      >
        暂时想不出
      </button>
    </div>
  </BaseSheet>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useItemStore } from '@/stores/useItemStore'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import DateTimePicker from '@/components/ui/DateTimePicker.vue'
import { defaultScheduleTimestamp } from '@/utils/scheduleGroups'

const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{ (e: 'done'): void }>()

const store = useItemStore()
const content = ref('')
const scheduleValue = ref(defaultScheduleTimestamp())
const saving = ref(false)
/** 三个出口共用 saving，这里记下点的是哪个，好让那个按钮自己动起来 */
const savingAction = ref<'next' | 'finish' | 'stall' | null>(null)
const error = ref('')

const project = computed(() => store.getProject(props.projectId))
const lastTitle = ref('')
watch(
  project,
  (current) => {
    if (current) lastTitle.value = current.title
  },
  { immediate: true }
)

watch(
  () => props.projectId,
  (id) => {
    if (!id) return
    content.value = ''
    scheduleValue.value = defaultScheduleTimestamp()
    error.value = ''
  }
)

const canSaveNext = computed(() => {
  return content.value.trim() !== '' && Number.isFinite(scheduleValue.value)
})

async function saveNext() {
  if (saving.value) return
  const scheduledAt = scheduleValue.value
  if (!content.value.trim()) {
    error.value = '请填写下一个具体动作'
    return
  }
  if (!Number.isFinite(scheduledAt)) {
    error.value = '请为下一个动作选择时间'
    return
  }
  error.value = ''
  saving.value = true
  try {
    savingAction.value = 'next'
    await store.addNextAction(props.projectId, {
      content: content.value.trim(),
      scheduledAt
    })
    emit('done')
  } catch (err) {
    error.value = (err as Error).message || '保存失败，请重试'
  } finally {
    saving.value = false
    savingAction.value = null
  }
}

async function finishProject() {
  if (saving.value) return
  error.value = ''
  saving.value = true
  try {
    savingAction.value = 'finish'
    await store.completeProject(props.projectId)
    emit('done')
  } catch (err) {
    error.value = (err as Error).message || '操作失败，请重试'
  } finally {
    saving.value = false
    savingAction.value = null
  }
}

async function stallProject() {
  if (saving.value) return
  error.value = ''
  saving.value = true
  try {
    savingAction.value = 'stall'
    await store.markProjectStalled(props.projectId)
    emit('done')
  } catch (err) {
    error.value = (err as Error).message || '操作失败，请重试'
  } finally {
    saving.value = false
    savingAction.value = null
  }
}
</script>
