<template>
  <BaseSheet :open="!!item" label="编辑事项" @close="close">
    <form class="space-y-3" @submit.prevent="save">
      <input
        id="edit-content"
        v-model="form.content"
        type="text"
        autocomplete="off"
        aria-label="内容"
        class="field-input"
        :disabled="saving"
      />

      <input
        v-if="item?.status === 'waiting'"
        id="edit-waiting-for"
        v-model="form.waitingFor"
        type="text"
        autocomplete="off"
        aria-label="跟进对象"
        placeholder="委派给谁"
        class="field-input"
        :disabled="saving"
      />

      <DateTimePicker
        id="edit-time"
        v-model="form.timeValue"
        :aria-label="item?.status === 'waiting' ? '跟进时间' : '计划时间'"
        :disabled="saving"
      />

      <div
        v-if="projectOptions.length > 0"
        class="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5"
        role="radiogroup"
        aria-label="归属项目"
      >
        <button
          v-for="option in projectChoices"
          :key="option.id"
          type="button"
          role="radio"
          :aria-checked="form.projectId === option.id"
          class="min-h-[44px] max-w-[220px] shrink-0 truncate rounded-full px-4 text-[15px] transition-colors duration-200"
          :class="
            form.projectId === option.id ? 'bg-primary-600 text-white' : 'bg-calm-100 text-calm-800'
          "
          :disabled="saving"
          @click="form.projectId = option.id"
        >
          {{ option.title }}
        </button>
      </div>

      <HardTimeCheck
        v-if="item?.status === 'actionable'"
        id="edit-hard-time"
        v-model="form.isHardTime"
        :disabled="saving"
      />

      <p v-if="error" class="text-[14px] text-clay-600" role="alert">{{ error }}</p>

      <button
        type="submit"
        class="btn-primary min-h-[52px] w-full"
        :disabled="saving || leaving !== null"
        :aria-busy="saving"
      >
        {{ saving ? '保存中...' : '保存' }}
      </button>

      <!-- 不打算按时做了：挪去以后再说，或者干脆不做；都能马上撤销 -->
      <div class="grid grid-cols-2 gap-2 border-t border-calm-100 pt-1">
        <button
          type="button"
          class="btn-text justify-center !text-calm-600"
          :disabled="saving || leaving !== null"
          :aria-busy="leaving === 'someday'"
          @click="setAside('someday')"
        >
          以后再说
        </button>
        <button
          type="button"
          class="btn-text justify-center !text-clay-600"
          :disabled="saving || leaving !== null"
          :aria-busy="leaving === 'drop'"
          @click="setAside('drop')"
        >
          不做了
        </button>
      </div>
    </form>
  </BaseSheet>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useItemStore } from '@/stores/useItemStore'
import type { Project } from '@/types'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import DateTimePicker from '@/components/ui/DateTimePicker.vue'
import HardTimeCheck from '@/components/ui/HardTimeCheck.vue'
import { defaultScheduleTimestamp } from '@/utils/scheduleGroups'
import { notifyUndoable } from '@/utils/undoToast'

const props = defineProps<{ itemId: string }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const store = useItemStore()
const item = computed(() => store.getItem(props.itemId))
const saving = ref(false)
const leaving = ref<'someday' | 'drop' | null>(null)
const error = ref('')

const form = reactive({
  content: '',
  timeValue: defaultScheduleTimestamp(),
  isHardTime: false,
  waitingFor: '',
  projectId: ''
})

const projectOptions = computed<Project[]>(() => {
  const currentId = item.value?.projectId ?? null
  return store.projects.filter(
    (project) => !project.archived || (currentId !== null && project.id === currentId)
  )
})

const projectChoices = computed(() => [
  { id: '', title: '不属于项目' },
  ...projectOptions.value.map(({ id, title }) => ({ id, title }))
])

watch(
  () => props.itemId,
  (id) => {
    const current = id ? store.getItem(id) : undefined
    if (!current) return
    form.content = current.content
    form.isHardTime = current.isHardTime
    form.waitingFor = current.waitingFor ?? ''
    form.projectId = current.projectId ?? ''
    const ts = current.status === 'waiting' ? current.followUpAt : current.scheduledAt
    form.timeValue = ts ?? defaultScheduleTimestamp()
    error.value = ''
  },
  { immediate: true }
)

function close() {
  if (saving.value || leaving.value) return
  emit('close')
}

async function setAside(kind: 'someday' | 'drop') {
  const current = item.value
  if (!current || saving.value || leaving.value) return
  leaving.value = kind
  error.value = ''
  try {
    const undo =
      kind === 'drop' ? await store.dropItem(current.id) : await store.moveToSomeday(current.id)
    emit('close')
    notifyUndoable(
      kind === 'drop' ? `已放下「${current.content}」` : `「${current.content}」移到以后再说了`,
      undo
    )
  } catch (err) {
    error.value = (err as Error).message || '操作失败，请重试'
  } finally {
    leaving.value = null
  }
}

async function save() {
  if (saving.value) return
  const current = item.value
  if (!current) return
  const content = form.content.trim()
  if (!content) {
    error.value = '事项内容不能为空'
    return
  }
  const ts = form.timeValue
  if (!Number.isFinite(ts)) {
    error.value = current.status === 'waiting' ? '请选择跟进时间' : '请选择计划时间'
    return
  }
  if (current.status === 'waiting' && !form.waitingFor.trim()) {
    error.value = '请填写跟进对象'
    return
  }

  error.value = ''
  saving.value = true
  try {
    if (current.status === 'waiting') {
      await store.updateItem(current.id, {
        content,
        followUpAt: ts,
        waitingFor: form.waitingFor.trim(),
        projectId: form.projectId === '' ? null : form.projectId
      })
    } else {
      await store.updateItem(current.id, {
        content,
        scheduledAt: ts,
        isHardTime: form.isHardTime,
        projectId: form.projectId === '' ? null : form.projectId
      })
    }
    emit('close')
  } catch (err) {
    error.value = (err as Error).message || '保存失败，请重试'
  } finally {
    saving.value = false
  }
}
</script>
