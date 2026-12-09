<template>
  <div class="flex flex-col items-center min-h-[calc(100vh-160px)]">
    <!-- 页面标题 -->
    <div class="mb-4 flex w-full max-w-md items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="eyebrow">倾诉</p>
        <h2 class="mt-1.5 text-[18px] font-semibold tracking-tight text-calm-900">
          这一刻，最接近的是哪种感觉？
        </h2>
        <p class="mt-1 text-[12px] text-calm-500">选择最接近你此刻感受的选项</p>
      </div>
      <button
        @click="showManager = true"
        aria-label="管理选项"
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-calm-400 transition-colors hover:bg-calm-100 hover:text-calm-700"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h8"/><path d="M16 6h4"/><circle cx="14" cy="6" r="2"/><path d="M4 12h4"/><path d="M12 12h8"/><circle cx="10" cy="12" r="2"/><path d="M4 18h8"/><path d="M16 18h4"/><circle cx="14" cy="18" r="2"/></svg>
      </button>
    </div>

    <!-- 选择选项 -->
    <div class="mb-2 w-full max-w-md space-y-2 max-h-[50vh] overflow-y-auto rounded-xl border border-calm-200 p-3">
      <button
        v-for="option in store.dumpOptions"
        :key="option.id"
        @click="toggleOption(option.id)"
        class="w-full rounded-xl border p-4 text-left transition-all duration-200 ease-swift"
        :class="{
          'border-primary-500 bg-primary-50 text-primary-800': selectedOptions.includes(option.id),
          'border-calm-200 bg-white text-calm-800 hover:border-calm-300 hover:bg-calm-50':
            !selectedOptions.includes(option.id)
        }"
      >
        <div class="flex items-center">
          <div
            class="mr-4 w-8 h-8 rounded-full border-2 flex items-center justify-center"
            :class="{
              'border-primary-500 bg-primary-500 text-white': selectedOptions.includes(option.id),
              'border-calm-300': !selectedOptions.includes(option.id)
            }"
          >
            <span v-if="selectedOptions.includes(option.id)">✓</span>
          </div>
          <div class="text-lg font-medium">{{ option.text }}</div>
        </div>
      </button>
    </div>

    <!-- 提示文字 -->
    <div class=" mb-4 max-w-sm text-center text-calm-500">
      <p class="mb-2">🧠 认知卸载 <span class="text-sm">({{ selectedTextsRef.length }})</span></p>
      <p class="text-sm truncate text-primary-700" v-if="selectedTextsRef.length > 0" >{{ selectedTextsRef.join(" | ") }}</p>
      <p class="text-sm" v-else>可以选择多个描述你此刻的感受</p>
    </div>

    <!-- 完成按钮（选择选项后显示） -->
    <button
      v-if="selectedOptions.length > 0"
      @click="goToResult"
      class="btn-primary w-full max-w-md"
    >
      完成
    </button>

      <!-- 跳过按钮 -->
      <!-- <button @click="skipSelection" class="intervention-skip-btn">跳过</button> -->

    <!-- 管理弹窗 -->
    <DumpOptionsManager :is-open="showManager" @close="showManager = false" />
  </div>
</template>

<script setup lang="ts">
import { ref, inject } from 'vue'
import { useRouter } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import DumpOptionsManager from './DumpOptionsManager.vue'

const router = useRouter()
const store = useUrgeStore()

// 从父组件注入的方法
const getRouteParams = inject<() => any>('getRouteParams')
const selectedOptions = ref<string[]>([])
const selectedTextsRef = ref<string[]>([])
const showManager = ref(false)


const toggleOption = (optionId: string) => {
  const index = selectedOptions.value.indexOf(optionId)
  if (index === -1) {
    selectedOptions.value.push(optionId)
  } else {
    selectedOptions.value.splice(index, 1)
  }

  // 完成干预并记录选择
  store.markInterventionCompleted()

  // 记录多个认知标签
  const selectedTexts = selectedOptions.value
    .map((id) => store.dumpOptions.find((opt) => opt.id === id)?.text || id)
    .filter(Boolean)

  selectedTextsRef.value = selectedTexts
  store.setCognitiveTag(selectedTexts.join('|'))
}

// 跳转到结果页面
const goToResult = () => {
  // 从父组件获取路由参数
  const routeParams = getRouteParams ? getRouteParams() : {}
  const taskIdFromRoute = routeParams.taskIdFromRoute
  const urgeLogId = routeParams.urgeLogId

  const query: Record<string, string> = {}
  if (taskIdFromRoute) query.taskId = taskIdFromRoute
  if (urgeLogId) query.urgeId = urgeLogId

  router.push({ path: '/result', query })
}

// const skipSelection = () => {
//   // 跳过时不标记为完成，直接返回首页
//   store.cancelIntervention()
//   router.push('/')
// }
</script>
