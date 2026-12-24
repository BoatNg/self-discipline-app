<template>
  <form class="space-y-6 pt-2" @submit.prevent="createTask">
    <div>
      <label for="task-name" class="field-label">任务名称</label>
      <input
        id="task-name"
        v-model="form.name"
        type="text"
        autocomplete="off"
        :placeholder="form.type === 'DO_WANT' ? '例如：每天读书 30 分钟' : '例如：不刷短视频'"
        class="field-input"
      />
    </div>

    <div role="group" aria-label="任务类型">
      <div class="grid grid-cols-2 gap-3">
        <button
          type="button"
          class="type-option"
          :class="{ 'is-selected': form.type === 'DO_WANT' }"
          :aria-pressed="form.type === 'DO_WANT'"
          @click="form.type = 'DO_WANT'"
        >
          想养成
        </button>
        <button
          type="button"
          class="type-option"
          :class="{ 'is-selected': form.type === 'DONT_WANT' }"
          :aria-pressed="form.type === 'DONT_WANT'"
          @click="form.type = 'DONT_WANT'"
        >
          想戒掉
        </button>
      </div>
    </div>

    <div>
      <div class="space-y-3">
        <div v-for="field in DATE_FIELDS" :key="field.key" class="flex items-center gap-4">
          <span class="shrink-0 text-[14px] font-medium text-calm-700">{{ field.label }}</span>
          <DateTimePicker
            :id="field.id"
            v-model="form[field.key]"
            date-only
            class="min-w-0 flex-1"
            :aria-label="`${field.label}日期`"
          />
        </div>
      </div>
      <p class="mt-2 text-[14px] tabular-nums text-calm-500">
        {{ totalDays > 0 ? `共 ${totalDays} 天` : '结束日期不能早于开始日期' }}
      </p>
    </div>

    <p v-if="errorMessage" class="text-[14px] text-clay-600" role="alert">{{ errorMessage }}</p>

    <button
      type="submit"
      :disabled="!isFormValid || isCreating"
      :aria-busy="isCreating"
      class="btn-primary min-h-[52px] w-full"
    >
      {{ isCreating ? '创建中...' : '创建任务' }}
    </button>
  </form>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import type { TaskType } from '@/types'
import DateTimePicker from '@/components/ui/DateTimePicker.vue'
import { DAY_MS, startOfDay } from '@/utils/scheduleGroups'

const router = useRouter()
const store = useUrgeStore()

const DATE_FIELDS = [
  { key: 'startDate', id: 'start-date', label: '开始' },
  { key: 'endDate', id: 'end-date', label: '结束' }
] as const

// 默认从今天开始，为期一个月
const oneMonthLater = new Date()
oneMonthLater.setMonth(oneMonthLater.getMonth() + 1)

const form = ref({
  name: '',
  type: 'DO_WANT' as TaskType,
  startDate: startOfDay(Date.now()),
  endDate: startOfDay(oneMonthLater.getTime())
})

const isCreating = ref(false)
const errorMessage = ref('')

// 起止日期都算在内，例如 12-07 到 12-14 是 8 天；结束早于开始时为 0
const totalDays = computed(() => {
  const { startDate, endDate } = form.value
  return endDate < startDate ? 0 : Math.round((endDate - startDate) / DAY_MS) + 1
})

const isFormValid = computed(() => form.value.name.trim() !== '' && totalDays.value > 0)

// 创建任务
const createTask = async () => {
  if (!isFormValid.value || isCreating.value) return

  errorMessage.value = ''
  isCreating.value = true

  try {
    await store.addTask(
      form.value.name.trim(),
      form.value.type,
      form.value.startDate,
      form.value.endDate,
      'DAILY', // 默认频率为每日
      undefined // 自定义天数
    )

    await router.push('/')
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '创建任务失败'
  } finally {
    isCreating.value = false
  }
}
</script>

<style scoped>
.type-option {
  @apply min-h-[64px] rounded-xl border border-calm-300 bg-white text-[17px] font-medium
         text-calm-700 transition-colors duration-200;
}

.type-option.is-selected {
  @apply border-primary-600 bg-primary-600 text-white;
}
</style>
