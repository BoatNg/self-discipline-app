<template>
  <div class="history-overview">
    <!-- 页面标题 -->
    <div class="mb-6">
      <p class="eyebrow">记录</p>
      <h1 class="mt-1.5 text-[22px] font-semibold tracking-tight text-calm-900">行为与任务进度</h1>
    </div>

    <!-- 加载状态 -->
    <div v-if="isLoading" class="space-y-8">
      <div class="card animate-pulse">
        <div class="h-6 bg-calm-200 rounded w-1/3 mb-4"></div>
        <div class="h-4 bg-calm-200 rounded w-2/3 mb-6"></div>
        <div class="space-y-3">
          <div v-for="i in 3" :key="i" class="h-12 bg-calm-100 rounded"></div>
        </div>
      </div>
      <div class="card animate-pulse">
        <div class="h-6 bg-calm-200 rounded w-1/3 mb-4"></div>
        <div class="space-y-4">
          <div v-for="i in 5" :key="i" class="h-16 bg-calm-100 rounded"></div>
        </div>
      </div>
    </div>

    <!-- 空状态 -->
    <div v-else-if="isEmpty" class="card px-6 py-12 text-center">
      <img :src="meditationImg" alt="" class="mx-auto mb-5 h-40 w-auto select-none" />
      <h2 class="text-[17px] font-semibold tracking-tight text-calm-900">还没有任务记录</h2>
      <p class="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-calm-500">
        创建「修」或「克」任务后，这里会显示每天的进度
      </p>
      <div class="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <router-link to="/task/create" class="btn-primary">创建任务</router-link>
        <router-link to="/" class="btn-secondary">返回首页</router-link>
      </div>
    </div>

    <!-- 正常内容 -->
    <div v-else class="space-y-8">
      <!-- 月视图日历 -->
      <MonthCalendar
        :month-data="store.monthViewData"
        :month-text="store.currentMonthText"
        :year="store.monthViewData.year"
        @month-change="handleMonthChange"
        @date-click="handleDateClick"
        class="card max-w-none"
      />

      <!-- 任务连续进度 -->
      <TaskProgressList
        :task-progresses="store.taskProgresses"
        @task-click="handleTaskClick"
        class="card"
      />

      <!-- 详情入口 -->
      <router-link
        to="/history/detail"
        class="mt-8 flex items-center justify-between border-t border-calm-200 pt-4 text-[14px] text-calm-600 transition-colors hover:text-calm-900"
      >
        <span>全部记录</span>
        <span aria-hidden="true">→</span>
      </router-link>
    </div>

    <!-- 规则说明：低频，默认收起 -->
    <details class="mt-8 border-t border-calm-200 pt-4">
      <summary class="cursor-pointer text-[12px] text-calm-400">连续天数怎么算</summary>
      <ul class="mt-2 space-y-1 text-[12px] leading-relaxed text-calm-500">
        <li>「修」：当天打卡即为成功日</li>
        <li>「克」：当天没有失败记录即为成功日</li>
        <li>失败日会让连续天数重新开始，没有记录不算失败</li>
      </ul>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useUrgeStore } from '@/stores/useUrgeStore'
import MonthCalendar from '@/components/MonthCalendar.vue'
import TaskProgressList from '@/components/TaskProgressList.vue'
import meditationImg from '@/assets/illustrations/meditation.svg'

const store = useUrgeStore()
const isLoading = ref(true)

// 检查是否为空状态
const isEmpty = computed(() => {
  return (
    store.tasks.length === 0 && store.urgeLogs.length === 0 && store.checkInRecords.length === 0
  )
})

// 处理任务点击
const handleTaskClick = (taskId: string) => {
  // 可以在这里实现跳转到任务详情或相关记录
  console.log('点击任务:', taskId)
  // 暂时只记录，后续可以扩展功能
}

// 处理月导航
const handleMonthChange = (direction: 'previous' | 'next' | 'current') => {
  switch (direction) {
    case 'previous':
      store.goToPreviousMonth()
      break
    case 'next':
      store.goToNextMonth()
      break
    case 'current':
      store.goToCurrentMonth()
      break
  }
}

// 处理日期点击
const handleDateClick = (date: Date) => {
  console.log('点击日期:', date)
  // 可以在这里实现显示该日期的详细记录
}

// 模拟加载
onMounted(() => {
  // 数据计算需要时间，延迟显示加载完成
  setTimeout(() => {
    isLoading.value = false
  }, 300)
})
</script>

<style scoped>
.history-overview {
  @apply pb-8 max-w-none;
}

.card {
  @apply bg-white rounded-xl p-6 border border-calm-200;
}

/* 平滑动画 */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
