<template>
  <div class="month-calendar w-full p-4">
    <!-- 月导航栏 -->
    <div class="mb-5">
      <div class="flex items-center justify-between gap-3">
        <div class="text-[17px] font-semibold tracking-tight text-calm-900">{{ monthText }}</div>
        <div class="flex items-center gap-1.5">
          <button
            @click="$emit('month-change', 'previous')"
            class="flex h-9 w-9 items-center justify-center rounded-full border border-calm-200 bg-white text-calm-600 transition-colors hover:bg-calm-100"
            title="上个月"
            aria-label="上个月"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>
          </button>
          <button
            @click="$emit('month-change', 'current')"
            class="h-9 rounded-full border border-calm-200 bg-white px-3 text-[12px] text-calm-600 transition-colors hover:bg-calm-100"
            title="回到本月"
          >
            本月
          </button>
          <button
            @click="$emit('month-change', 'next')"
            class="flex h-9 w-9 items-center justify-center rounded-full border border-calm-200 bg-white text-calm-600 transition-colors hover:bg-calm-100"
            title="下个月"
            aria-label="下个月"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>
          </button>
        </div>
      </div>
    </div>

    <!-- 星期头部 -->
    <div class="grid grid-cols-7 gap-1 sm:gap-2 mb-2">
      <div
        v-for="dayName in ['日', '一', '二', '三', '四', '五', '六']"
        :key="dayName"
        class="text-center"
      >
        <div class="text-sm font-medium text-calm-700">
          {{ dayName }}
        </div>
      </div>
    </div>

    <!-- 月日历网格 -->
    <div class="grid grid-cols-7 gap-1 sm:gap-2">
      <div
        v-for="day in monthData.days"
        :key="day.dateKey"
        @click="$emit('date-click', day.date)"
        :class="[
          getDateCellClass(day),
          day.isToday ? 'ring-2 ring-primary-600 ring-offset-1' : '',
          day.isCurrentMonth ? 'cursor-pointer hover:shadow-sm transition-shadow' : 'cursor-default'
        ]"
        class="rounded-lg p-2 flex flex-col h-20 overflow-hidden"
      >
        <!-- 日期数字 -->
        <div class="flex justify-between items-start mb-1">
          <div class="flex items-center">
            <div
              :class="{
                'w-6 h-6 bg-primary-700 text-white': day.isToday,
                'text-calm-600': day.isCurrentMonth,
                'text-calm-400': !day.isCurrentMonth
              }"
              class="rounded-full flex items-center justify-center font-medium text-sm"
            >
              {{ day.dayNumber }}
            </div>
          </div>
        </div>

        <!-- 任务状态列表（移动端优化） -->
        <template v-if="day.isCurrentMonth">
          <div v-if="day.taskStatusDetails.length > 0" class="flex-1 overflow-y-auto max-h-14">
            <div class="flex flex-wrap items-center justify-center  gap-1 ">
              <div
                v-for="taskDetail in day.taskStatusDetails"
                :key="taskDetail.taskId"
                class="flex items-center justify-center"
                :title="`${taskDetail.taskName}: ${getStatusText(taskDetail.status)}`"
              >
                <div
                  class="w-2.5 h-2.5 rounded-full"
                  :class="getTaskStatusDotClass(taskDetail.status)"
                ></div>
              </div>
            </div>
          </div>
          <div v-else class="flex-1"></div>
        </template>
        <template v-else>
          <div class="flex-1"></div>
        </template>
      </div>
    </div>

    <!-- 图例 -->
    <div
      class="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-calm-200 pt-4 text-[11px] text-calm-500"
    >
      <span class="flex items-center gap-1.5">
        <span
          class="flex h-4 w-4 items-center justify-center rounded-full bg-primary-700 text-[9px] font-medium text-white"
          >今</span
        >
        今天
      </span>
      <span class="flex items-center gap-1.5">
        <span class="h-2 w-2 rounded-full bg-primary-600"></span>成功
      </span>
      <span class="flex items-center gap-1.5">
        <span class="h-2 w-2 rounded-full bg-clay-500"></span>失败
      </span>
      <span class="flex items-center gap-1.5">
        <span class="h-2 w-2 rounded-full bg-calm-300"></span>未进行
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { MonthViewData, MonthViewTaskStatus } from '@/utils/monthCalendar'

interface Props {
  monthData: MonthViewData
  monthText: string
  year: number
}

defineProps<Props>()

defineEmits<{
  'month-change': [direction: 'previous' | 'next' | 'current']
  'date-click': [date: Date]
}>()

// 获取日期单元格样式类
const getDateCellClass = (day: any) => {
  if (!day.isCurrentMonth) {
    return 'opacity-40 bg-calm-50'
  }

  // 默认状态
  return 'border border-calm-200 bg-white'
}

// 获取状态文本
const getStatusText = (status: MonthViewTaskStatus) => {
  switch (status) {
    case 'SUCCESS':
      return '成功'
    case 'FAILURE':
      return '失败'
    case 'PENDING':
      return '未进行'
    default:
      return '未知'
  }
}

// 获取任务状态对应的圆点样式类
const getTaskStatusDotClass = (status: MonthViewTaskStatus) => {
  switch (status) {
    case 'SUCCESS':
      return 'bg-primary-600'
    case 'FAILURE':
      return 'bg-clay-500'
    case 'PENDING':
      return 'bg-calm-400'
    default:
      return 'bg-calm-300' // 空白状态
  }
}
</script>

<style scoped>
.month-calendar {
  @apply select-none;
}

/* 任务圆点样式 */
.task-dot {
  min-width: 0.625rem;
  min-height: 0.625rem;
}

/* 日期单元格悬停效果 */
.border {
  @apply transition-colors duration-200;
}

.border:hover {
  @apply shadow-sm;
}

/* 任务状态列表滚动优化 */
.overflow-y-auto {
  scrollbar-width: none; /* Firefox */
  -ms-overflow-style: none; /* IE and Edge */
}

.overflow-y-auto::-webkit-scrollbar {
  display: none; /* Chrome, Safari, Opera */
}

/* 响应式调整 */
@media (max-width: 640px) {
  .grid-cols-7 {
    grid-template-columns: repeat(7, minmax(0, 1fr));
  }

  .h-20 {
    height: 5rem;
  }

  .max-h-14 {
    max-height: 3.5rem;
  }

  .p-2 {
    padding: 0.375rem;
  }

  .text-xs {
    font-size: 0.625rem;
    line-height: 0.875rem;
  }

  .w-6 {
    width: 1.25rem;
  }

  .h-6 {
    height: 1.25rem;
  }

  /* 任务圆点响应式调整 */
  .task-dot {
    min-width: 0.5rem;
    min-height: 0.5rem;
  }
}

@media (max-width: 375px) {
  .gap-2 {
    gap: 0.125rem;
  }

  .h-20 {
    height: 4.5rem;
  }

  .max-h-14 {
    max-height: 3rem;
  }

  .p-2 {
    padding: 0.25rem;
  }

  .text-xs {
    font-size: 0.5625rem;
    line-height: 0.75rem;
  }

  /* 任务圆点小屏幕调整 */
  .task-dot {
    min-width: 0.4375rem;
    min-height: 0.4375rem;
  }
}
</style>
