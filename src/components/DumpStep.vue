<template>
  <div class="flex flex-1 flex-col">
    <h1 class="focus-title mt-4">此刻，心里是什么感觉？</h1>

    <textarea
      v-model="text"
      rows="4"
      maxlength="60"
      aria-label="此刻的感受"
      placeholder="写一句就好"
      class="mt-6 w-full resize-none rounded-2xl bg-white p-4 text-[17px] leading-relaxed text-calm-900 placeholder:text-calm-500 focus:outline-none focus:ring-2 focus:ring-primary-300"
    ></textarea>

    <div class="mt-3 flex flex-wrap gap-2">
      <button type="button" class="dump-chip is-picker" @click="showPicker = true">
        从选项选择
      </button>
      <button
        v-for="item in recentInputs"
        :key="item"
        type="button"
        class="dump-chip"
        @click="appendText(item)"
      >
        <span class="truncate">{{ item }}</span>
      </button>
    </div>

    <button
      type="button"
      :disabled="!canSubmit || submitting"
      :aria-busy="submitting"
      class="btn-invert mt-auto"
      @click="finish"
    >
      {{ submitting ? '保存中...' : '完成' }}
    </button>

    <BaseSheet :open="showPicker" label="选择描述" @close="showPicker = false">
      <div class="flex flex-wrap gap-2">
        <button
          v-for="option in store.dumpOptions"
          :key="option.id"
          type="button"
          class="min-h-[44px] rounded-full px-4 py-2 text-left text-[15px] transition-colors duration-200"
          :class="
            selectedOptions.includes(option.id)
              ? 'bg-primary-600 text-white'
              : 'bg-calm-100 text-calm-800'
          "
          :aria-pressed="selectedOptions.includes(option.id)"
          @click="toggleOption(option.id)"
        >
          {{ option.text }}
        </button>
      </div>
      <button
        type="button"
        :disabled="!selectedOptions.length"
        class="btn-primary mt-5 min-h-[52px] w-full"
        @click="applySelection"
      >
        使用
      </button>
    </BaseSheet>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, inject } from 'vue'
import { useRouter } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { notifyError } from '@/utils/notify'
import BaseSheet from '@/components/ui/BaseSheet.vue'

const router = useRouter()
const store = useUrgeStore()

const getRouteParams = inject<() => any>('getRouteParams')
const text = ref('')
const selectedOptions = ref<string[]>([])
const showPicker = ref(false)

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

const submitting = ref(false)

const finish = async () => {
  const value = text.value.trim()
  if (!value || submitting.value) return
  submitting.value = true
  try {
    await store.setCognitiveTag(value)
    await store.rememberDumpInput(value)
    await store.markInterventionCompleted()
    goToResult()
  } catch (err) {
    notifyError(err, '保存失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.dump-chip {
  @apply flex min-h-[44px] max-w-full items-center rounded-full bg-primary-700 px-4 text-[14px]
         text-primary-100 active:bg-primary-600;
}

.dump-chip.is-picker {
  @apply bg-primary-300 font-medium text-primary-900;
}
</style>
