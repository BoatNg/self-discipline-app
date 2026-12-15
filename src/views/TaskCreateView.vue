<template>
  <div class="animate-page-enter flex flex-col min-h-[calc(100vh-120px)]">
    <div class="mb-6">
      <p class="eyebrow">任务</p>
      <h2 class="mt-1.5 text-[22px] font-semibold tracking-tight text-calm-900">创建新任务</h2>
    </div>

    <div class="space-y-6">
      <div>
        <label for="task-name" class="mb-2 block text-[13px] font-medium text-calm-700">
          任务名称
        </label>
        <input
          id="task-name"
          v-model="form.name"
          type="text"
          placeholder="例如：每天读书 30 分钟"
          class="w-full rounded-xl border border-calm-300 bg-white px-4 py-3 text-[15px] text-calm-900 placeholder:text-calm-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
        />
      </div>

      <div>
        <p class="mb-2 text-[13px] font-medium text-calm-700">任务类型</p>
        <div class="grid grid-cols-2 gap-3">
          <button
            @click="form.type = 'DO_WANT'"
            class="min-h-[92px] rounded-xl border p-4 text-left transition-all duration-200 ease-swift"
            :class="
              form.type === 'DO_WANT'
                ? 'border-primary-500 bg-primary-50'
                : 'border-calm-200 bg-white hover:border-primary-300 hover:bg-primary-50/40'
            "
          >
            <span class="text-[15px] font-semibold text-calm-900">修</span>
            <span class="mt-1 block text-[12px] leading-relaxed text-calm-500">目标打卡</span>
          </button>
          <button
            @click="form.type = 'DONT_WANT'"
            class="min-h-[92px] rounded-xl border p-4 text-left transition-all duration-200 ease-swift"
            :class="
              form.type === 'DONT_WANT'
                ? 'border-clay-500 bg-clay-50'
                : 'border-calm-200 bg-white hover:border-clay-300 hover:bg-clay-50/40'
            "
          >
            <span class="text-[15px] font-semibold text-calm-900">克</span>
            <span class="mt-1 block text-[12px] leading-relaxed text-calm-500">冲动控制</span>
          </button>
        </div>
      </div>

      <div>
        <p class="mb-2 text-[13px] font-medium text-calm-700">任务周期</p>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label for="start-date" class="mb-1 block text-[12px] text-calm-500">开始日期</label>
            <input
              id="start-date"
              v-model="form.startDate"
              type="date"
              class="w-full rounded-xl border border-calm-300 bg-white px-3 py-3 text-[13px] text-calm-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
          </div>
          <div>
            <label for="end-date" class="mb-1 block text-[12px] text-calm-500">结束日期</label>
            <input
              id="end-date"
              v-model="form.endDate"
              type="date"
              class="w-full rounded-xl border border-calm-300 bg-white px-3 py-3 text-[13px] text-calm-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
          </div>
        </div>
        <p class="mt-3 text-[12px] text-calm-500">
          任务周期：<span class="font-medium text-calm-700">{{ totalDays }}</span> 天
        </p>
      </div>

      <div v-if="errorMessage" class="rounded-xl border border-clay-200 bg-clay-50 p-3">
        <p class="text-[13px] text-clay-600">{{ errorMessage }}</p>
      </div>
    </div>

    <div class="mt-auto space-y-3 pt-8">
      <button
        @click="createTask"
        :disabled="!isFormValid || isCreating"
        class="btn-primary w-full"
      >
        {{ isCreating ? '创建中...' : '创建任务' }}
      </button>
      <button @click="cancel" class="btn-secondary w-full">取消</button>
    </div>
  </div>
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
  const tomorrow = new Date(today)
  tomorrow.setDate(tomorrow.getDate() + 1)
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
    store.addTask(
      form.value.name.trim(),
      form.value.type,
      startTimestamp,
      endTimestamp,
      'DAILY', // 默认频率为每日
      undefined // 自定义天数
    )

    // 显示成功提示
    setTimeout(() => {
      router.push('/')
    }, 500)
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '创建任务失败'
  } finally {
    isCreating.value = false
  }
}

// 取消
const cancel = () => {
  router.push('/')
}
</script>

<style scoped>
/* 自定义样式 */
</style>
