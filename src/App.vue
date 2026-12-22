<template>
  <div
    class="min-h-screen bg-calm-50"
    :style="{
      overscrollBehavior: 'none',
      '--hero-inset': showHeader ? '0px' : 'env(safe-area-inset-top, 0px)'
    }"
  >
    <header
      v-if="showHeader"
      data-app-header
      class="sticky top-0 z-10 bg-primary-800 text-white safe-top"
    >
      <div class="mx-auto flex min-h-[56px] w-full max-w-2xl items-center px-5">
        <router-link
          v-if="backTarget"
          :to="backTarget"
          aria-label="返回"
          class="-ml-3 flex h-11 w-11 items-center justify-center rounded-full !text-white focus-visible:outline-white active:bg-primary-700"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m15 5-7 7 7 7" />
          </svg>
        </router-link>
        <h1 class="text-[20px] font-semibold">{{ currentTitle }}</h1>
      </div>
    </header>
    <!-- 顶栏隐藏时（干预/结果页）由这里让出状态栏的安全区 -->
    <div
      :style="{
        paddingTop: showHeader ? '1rem' : 'calc(env(safe-area-inset-top, 0px) + 1rem)'
      }"
    ></div>
    <main
      class="mx-auto w-full max-w-2xl px-5 safe-bottom"
      :class="{
        'pb-with-button': showNavigation && route.name === 'home',
        'pb-with-nav': showNavigation && route.name !== 'home'
      }"
    >
      <router-view />
    </main>

    <nav
      v-if="showNavigation"
      class="fixed bottom-0 left-0 right-0 z-20 bg-calm-50 border-t border-calm-200 navigation-safe nav-height-safe"
    >
      <div class="mx-auto flex w-full max-w-2xl justify-around items-stretch">
        <router-link
          v-for="item in navigationItems"
          :key="item.to"
          :to="item.to"
          class="relative flex flex-col items-center justify-center gap-1 w-20 min-h-[52px] py-2.5 transition-colors duration-200"
          :class="item.isActive ? 'text-primary-700' : 'text-calm-400 hover:text-calm-600'"
          :aria-current="item.isActive ? 'page' : undefined"
        >
          <svg
            v-if="item.icon === 'home'"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M3 10.5 12 3l9 7.5" />
            <path d="M5 9.5V21h14V9.5" />
          </svg>
          <svg
            v-else-if="item.icon === 'items'"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <rect x="4" y="4" width="16" height="16" rx="3" />
            <path d="m8 12 2.6 2.6L16 9.4" />
          </svg>
          <svg
            v-else-if="item.icon === 'calendar'"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
            <path d="M3.5 10h17" />
            <path d="M8 3v4" />
            <path d="M16 3v4" />
          </svg>
          <svg
            v-else
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M4 6h8" />
            <path d="M16 6h4" />
            <circle cx="14" cy="6" r="2" />
            <path d="M4 12h4" />
            <path d="M12 12h8" />
            <circle cx="10" cy="12" r="2" />
            <path d="M4 18h8" />
            <path d="M16 18h4" />
            <circle cx="14" cy="18" r="2" />
          </svg>
          <span class="text-[11px] font-medium">{{ item.label }}</span>
          <span
            v-if="item.badge"
            class="absolute right-2 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-clay-500 px-1 text-[10px] font-semibold leading-none text-white"
            :aria-label="`收件箱 ${item.badge} 条`"
            >{{ item.badge > 99 ? '99+' : item.badge }}</span
          >
        </router-link>
      </div>
    </nav>

    <!-- 全局快速捕获入口 -->
    <button
      v-if="showCapture"
      type="button"
      aria-label="快速捕捉"
      class="fixed right-5 z-30 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-primary-600 text-white shadow-lift transition-all duration-200 ease-swift hover:bg-primary-700 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 focus-visible:ring-offset-2 focus-visible:ring-offset-calm-50"
      style="bottom: calc(4rem + env(safe-area-inset-bottom, 0px) + 1rem)"
      @click="openCapture()"
    >
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M12 5v14" />
        <path d="M5 12h14" />
      </svg>
    </button>

    <CaptureSheet :open="captureOpen" @close="captureOpen = false" />

    <!-- 全局提示条 -->
    <div
      v-if="notice"
      class="fixed top-0 left-0 right-0 z-50 bg-clay-50 border-b border-clay-200 px-4 py-2 safe-top"
      role="alert"
    >
      <div class="container mx-auto flex items-center justify-between text-sm text-clay-600">
        <span>{{ notice }}</span>
        <button class="ml-3 text-clay-500" aria-label="关闭提示" @click="notice = ''">✕</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { useItemStore } from '@/stores/useItemStore'
import CaptureSheet from '@/components/CaptureSheet.vue'
import { openCapture } from '@/utils/capture'

const route = useRoute()
const store = useUrgeStore()
const itemStore = useItemStore()

const notice = ref('')
let noticeTimer: ReturnType<typeof setTimeout> | null = null

const captureOpen = ref(false)

const onAppError = (event: Event) => {
  const detail = (event as CustomEvent<string>).detail
  if (!detail) return
  notice.value = detail
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, 4000)
}

const onOpenCapture = () => {
  captureOpen.value = true
}

watch(
  () => route.name,
  () => {
    captureOpen.value = false
  }
)

onMounted(() => {
  window.addEventListener('app-error', onAppError as EventListener)
  window.addEventListener('open-capture', onOpenCapture)
})

onUnmounted(() => {
  window.removeEventListener('app-error', onAppError as EventListener)
  window.removeEventListener('open-capture', onOpenCapture)
  if (noticeTimer) clearTimeout(noticeTimer)
})

const currentTitle = computed(() => {
  return (route.meta.title as string) || '一念'
})

// 登录页与干预流程不显示顶栏和底部导航
const isFocusedPage = computed(() => {
  return route.name === 'login' || route.name === 'intervention' || store.isInIntervention
})

// 首页与记录页自带通栏头图，不再叠一层顶栏
const HERO_ROUTE_NAMES = ['home', 'history-overview']

const showHeader = computed(
  () => !isFocusedPage.value && !HERO_ROUTE_NAMES.includes(route.name as string)
)

const showNavigation = computed(() => !isFocusedPage.value)

// 子页面的返回位置；没有列出的是一级页面
const backTarget = computed(() => {
  switch (route.name) {
    case 'items-inbox':
    case 'items-someday':
      return '/items'
    case 'items-project-create':
      if (route.query.from === 'inbox') return '/items/inbox'
      if (route.query.from === 'someday') return '/items/someday'
      return '/items?view=projects'
    case 'items-project-detail':
      return '/items?view=projects'
    case 'history-detail':
      return '/history'
    case 'checkin':
    case 'task-create':
      return '/'
    default:
      return ''
  }
})

// 只在列表类页面提供捕获入口，表单与干预流程里不打扰
const CAPTURE_ROUTE_NAMES = ['home', 'items', 'items-inbox', 'items-someday', 'history-overview']

const showCapture = computed(
  () => !isFocusedPage.value && CAPTURE_ROUTE_NAMES.includes(route.name as string)
)

const ITEM_ROUTE_NAMES = [
  'items',
  'items-inbox',
  'items-someday',
  'items-project-create',
  'items-project-detail'
]

const navigationItems = computed(() => {
  return [
    {
      to: '/',
      label: '首页',
      icon: 'home',
      badge: 0,
      isActive: route.name === 'home'
    },
    {
      to: '/items',
      label: '事项',
      icon: 'items',
      badge: itemStore.inboxCount,
      isActive: ITEM_ROUTE_NAMES.includes(route.name as string)
    },
    {
      to: '/history',
      label: '记录',
      icon: 'calendar',
      badge: 0,
      isActive: route.name === 'history-overview' || route.name === 'history-detail'
    },
    {
      to: '/settings',
      label: '设置',
      icon: 'settings',
      badge: 0,
      isActive: route.name === 'settings'
    }
  ]
})
</script>

<style scoped>
.router-link-active {
  @apply text-primary-500 font-medium;
}

.router-link-exact-active {
  @apply text-primary-600;
}
</style>
