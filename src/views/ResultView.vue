<template>
  <div class="animate-page-enter flex flex-col min-h-[calc(100vh-120px)]">
    <div class="mb-6">
      <p class="eyebrow">最后一步</p>
      <h2 class="mt-1.5 text-[22px] font-semibold tracking-tight text-calm-900">这次怎么样？</h2>
      <p class="mt-1 text-[13px] text-calm-500">选一个最符合你现在的状态</p>
    </div>

    <div class="mb-5 grid w-full max-w-md grid-cols-1 gap-3">
      <button
        @click="selectOutcome('resisted')"
        class="card card-hover flex items-center gap-4 p-5 text-left"
        :class="selectedOutcome === 'resisted' ? '!border-primary-400 !bg-primary-50' : ''"
      >
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          :class="selectedOutcome === 'resisted' ? 'bg-primary-600 text-white' : 'bg-calm-100 text-calm-600'"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>
        </span>
        <span class="min-w-0">
          <span class="block text-[15px] font-semibold text-calm-900">我扛住了</span>
          <span class="mt-0.5 block text-[12px] text-calm-500">冲动过去了，我没有屈服</span>
        </span>
      </button>

      <button
        @click="selectOutcome('relapsed')"
        class="card card-hover flex items-center gap-4 p-5 text-left"
        :class="selectedOutcome === 'relapsed' ? '!border-calm-400 !bg-calm-100' : ''"
      >
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          :class="selectedOutcome === 'relapsed' ? 'bg-calm-600 text-white' : 'bg-calm-100 text-calm-600'"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>
        </span>
        <span class="min-w-0">
          <span class="block text-[15px] font-semibold text-calm-900">我没扛住</span>
          <span class="mt-0.5 block text-[12px] text-calm-500">我还是做了，但没关系</span>
        </span>
      </button>
    </div>

    <p class="mb-6 max-w-sm text-center text-[12px] leading-relaxed text-calm-400">
      两种结果都算数，使用工具本身就是进步
    </p>

    <div v-if="store.isInIntervention" class="mb-5 w-full max-w-md">
      <div class="card p-4">
        <p class="text-[13px] font-medium text-calm-700">
          关联「克」任务<span class="font-normal text-calm-400">（可选）</span>
        </p>

        <div
          v-if="selectedTaskId"
          class="mt-3 flex items-center justify-between rounded-lg border border-primary-200 bg-primary-50 p-3"
        >
          <div class="flex items-center gap-2">
            <span class="flex h-5 w-5 items-center justify-center rounded-full bg-primary-600 text-white">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>
            </span>
            <span class="text-[13px] font-medium text-primary-700">{{ getSelectedTaskName() }}</span>
          </div>
          <button @click="clearTaskSelection" class="min-h-[36px] px-1 text-[12px] text-calm-500 hover:text-calm-700">
            取消
          </button>
        </div>

        <button
          v-if="!hasAutoMatchedTask"
          @click="showTaskSelection = true"
          class="btn-secondary mt-3 w-full text-[13px] text-primary-700"
        >
          {{ selectedTaskId ? '重新选择' : '选择「克」任务' }}
        </button>

        <div v-if="store.tasks.filter((t) => t.type === 'DONT_WANT').length === 0" class="mt-3">
          <p class="mb-2 text-[12px] text-calm-400">还没有「克」类型的任务</p>
          <button
            @click="showAddTask = true"
            class="btn-secondary w-full text-[13px] text-primary-700"
          >
            添加新任务
          </button>
        </div>
      </div>
    </div>

    <button
      @click="completeIntervention"
      class="btn-primary mt-auto w-full max-w-md"
      :disabled="!selectedOutcome"
    >
      完成记录
    </button>

    <!-- 任务选择底部弹窗 -->
    <div
      v-if="showTaskSelection"
      class="fixed inset-0 bg-black bg-opacity-50 flex items-end justify-center z-50"
      @click.self="showTaskSelection = false"
    >
      <div class="bg-white rounded-t-2xl w-full max-w-md max-h-[80vh] overflow-y-auto">
        <div class="p-6">
          <h3 class="mb-4 text-[17px] font-semibold tracking-tight text-calm-900">这次冲动更像是哪个任务？</h3>

          <!-- 任务列表（只显示"我不要"任务） -->
          <div class="space-y-3 mb-6">
            <button
              v-for="task in store.tasks.filter((t) => t.type === 'DONT_WANT')"
              :key="task.id"
              @click="selectTask(task.id)"
              class="w-full p-4 text-left rounded-xl border-2 transition-all duration-200"
              :class="{
                'border-primary-500 bg-primary-50': selectedTaskId === task.id,
                'border-calm-200 bg-white hover:border-primary-300 hover:bg-primary-50':
                  selectedTaskId !== task.id
              }"
            >
              <div class="flex items-center">
                <div
                  class="w-6 h-6 rounded-full border-2 mr-3 flex items-center justify-center"
                  :class="{
                    'border-primary-500 bg-primary-500': selectedTaskId === task.id,
                    'border-calm-300': selectedTaskId !== task.id
                  }"
                >
                  <span v-if="selectedTaskId === task.id" class="text-white text-xs">✓</span>
                </div>
                <span>{{ task.name }}</span>
              </div>
            </button>
          </div>

          <!-- 不确定/不关联选项 -->
          <button
            @click="clearTaskSelection"
            class="w-full p-4 text-center rounded-xl border-2 border-calm-200 bg-white text-calm-600 hover:border-calm-300 hover:bg-calm-50 transition-all duration-200"
          >
            不确定 / 不关联
          </button>
        </div>
      </div>
    </div>

    <!-- 快速添加任务弹窗 -->
    <div
      v-if="showAddTask"
      class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50"
      @click.self="showAddTask = false"
    >
      <div class="bg-white rounded-2xl p-6 w-full max-w-md">
        <h3 class="text-lg font-medium text-calm-800 mb-4">添加新任务</h3>

        <input
          v-model="newTaskName"
          type="text"
          placeholder="输入任务名称，如：不刷短视频"
          class="w-full p-3 border border-calm-300 rounded-lg mb-4 focus:outline-none focus:ring-2 focus:ring-primary-300"
          @keyup.enter="addTaskFromResult"
        />

        <div class="flex space-x-3">
          <button @click="showAddTask = false" class="btn-secondary flex-1">取消</button>
          <button
            @click="addTaskFromResult"
            :disabled="!newTaskName.trim()"
            class="btn-primary flex-1"
          >
            添加
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import type { Outcome } from '@/types'

const router = useRouter()
const route = useRoute()
const store = useUrgeStore()
const selectedOutcome = ref<Outcome>(null)
const selectedTaskId = ref<string | undefined>(undefined)
const hasAutoMatchedTask = ref(false)
const showTaskSelection = ref(false)
const showAddTask = ref(false)
const newTaskName = ref('')

// 从路由查询参数中获取任务ID和干预ID
onMounted(() => {
  const taskIdFromRoute = route.query.taskId as string
  const urgeIdFromRoute = route.query.urgeId as string

  console.log('结果页面接收到的参数:', { taskIdFromRoute, urgeIdFromRoute })

  // 如果有从路由传递的任务ID，且任务存在且是"我不要"类型，设置为自动匹配
  if (taskIdFromRoute) {
    const task = store.tasks.find((t) => t.id === taskIdFromRoute && t.type === 'DONT_WANT')
    if (task) {
      selectedTaskId.value = taskIdFromRoute
      hasAutoMatchedTask.value = true
    }
  }
})

const selectOutcome = (outcome: 'resisted' | 'relapsed') => {
  selectedOutcome.value = outcome
}

const selectTask = (taskId: string) => {
  selectedTaskId.value = taskId
  showTaskSelection.value = false
}

const clearTaskSelection = () => {
  selectedTaskId.value = undefined
  showTaskSelection.value = false
}

const addTaskFromResult = () => {
  if (newTaskName.value.trim()) {
    const newTask = store.addTask(newTaskName.value.trim())
    // 自动关联新创建的任务
    selectedTaskId.value = newTask.id
    newTaskName.value = ''
    showAddTask.value = false
  }
}

const getSelectedTaskName = () => {
  if (!selectedTaskId.value) return ''
  const task = store.tasks.find((t) => t.id === selectedTaskId.value)
  return task ? task.name : ''
}

const completeIntervention = () => {
  if (selectedOutcome.value) {
    store.completeIntervention(selectedOutcome.value, selectedTaskId.value)
    router.push('/')
  }
}
</script>
