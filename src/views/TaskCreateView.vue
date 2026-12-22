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
      <div class="grid grid-cols-2 gap-3">
        <div class="min-w-0">
          <label for="start-date" class="field-label">开始</label>
          <input id="start-date" v-model="form.startDate" type="date" class="field-input !px-3" />
        </div>
        <div class="min-w-0">
          <label for="end-date" class="field-label">结束</label>
          <input id="end-date" v-model="form.endDate" type="date" class="field-input !px-3" />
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
      class="btn-primary min-h-[52px] w-full"
    >
      {{ isCreating ? '创建中...' : '创建任务' }}
    </button>
  </form>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import type { TaskType } from '@/types'

const router = useRouter()
const store = useUrgeStore()

// 表单数据
const form = ref({
  name: '',
  type: 'DO_WANT' as TaskType,
  startDate: '',
  endDate: ''
})

const isCreating = ref(false)
const errorMessage = ref('')

// 计算总天数
const totalDays = computed(() => {
  if (!form.value.startDate || !form.value.endDate) return 0

  const start = new Date(form.value.startDate).getTime()
  const end = new Date(form.value.endDate).getTime()

  if (end < start) return 0

  // 起止日期都算在内，例如 12-07 到 12-14 是 8 天
  return Math.round((end - start) / (24 * 60 * 60 * 1000)) + 1
})

// 表单验证
const isFormValid = computed(() => {
  return (
    form.value.name.trim() !== '' &&
    form.value.startDate !== '' &&
    form.value.endDate !== '' &&
    totalDays.value > 0
  )
})

// 初始化日期
onMounted(() => {
  const today = new Date()
  const nextMonth = new Date(today)
  nextMonth.setMonth(nextMonth.getMonth() + 1)

  // 设置默认开始日期为今天
  form.value.startDate = formatDateForInput(today)
  // 设置默认结束日期为一个月后
  form.value.endDate = formatDateForInput(nextMonth)
})

// 格式化日期为YYYY-MM-DD
const formatDateForInput = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// 创建任务
const createTask = async () => {
  if (!isFormValid.value) return

  errorMessage.value = ''
  isCreating.value = true

  try {
    // 验证日期
    const startDateObj = new Date(form.value.startDate)
    const endDateObj = new Date(form.value.endDate)
    startDateObj.setHours(0, 0, 0, 0)
    endDateObj.setHours(0, 0, 0, 0)
    const startTimestamp = startDateObj.getTime()
    const endTimestamp = endDateObj.getTime()

    if (endTimestamp < startTimestamp) {
      throw new Error('结束日期不能早于开始日期')
    }

    // 创建任务
    await store.addTask(
      form.value.name.trim(),
      form.value.type,
      startTimestamp,
      endTimestamp,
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
