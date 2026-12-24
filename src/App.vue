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
      class="fixed bottom-0 left-0 right-0 z-20 border-t border-calm-200 bg-white navigation-safe nav-height-safe"
    >
      <div class="mx-auto flex w-full max-w-2xl justify-around items-stretch">
        <router-link
          v-for="item in navigationItems"
          :key="item.to"
          :to="item.to"
          class="relative flex flex-col items-center justify-center gap-1 w-20 min-h-[52px] py-2.5 transition-colors duration-200"
          :class="item.isActive ? 'text-primary-700' : 'text-calm-500'"
          :aria-current="item.isActive ? 'page' : undefined"
        >
          <span class="relative">
            <NavIcon :name="item.icon" :active="item.isActive" />
            <span
              v-if="item.badge"
              class="absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-clay-500 px-1 text-[10px] font-semibold leading-none text-white"
              :aria-label="`收件箱 ${item.badge} 条`"
              >{{ item.badge > 99 ? '99+' : item.badge }}</span
            >
          </span>
          <span class="text-[11px]" :class="item.isActive ? 'font-semibold' : ''">{{
            item.label
          }}</span>
        </router-link>
      </div>
    </nav>

    <!-- 全局快速捕获入口 -->
    <button
      v-if="showCapture"
      type="button"
      aria-label="快速捕捉"
      class="fixed right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-primary-600 text-white shadow-[0_6px_18px_rgba(17,59,47,0.28)] transition-all duration-200 ease-swift hover:bg-primary-700 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 focus-visible:ring-offset-2 focus-visible:ring-offset-calm-50"
      :class="captureHidden ? 'pointer-events-none translate-y-28 opacity-0' : ''"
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

    <RouteProgress />
    <SaveStatus />

    <!-- 全局提示条 -->
    <div class="toast-stack">
      <Transition name="toast">
        <ToastCard
          v-if="toast"
          :message="toast.message"
          :tone="toast.tone"
          :action-label="toast.actionLabel"
          @action="runToastAction"
          @close="toast = null"
        />
      </Transition>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { useItemStore } from '@/stores/useItemStore'
import RouteProgress from '@/components/RouteProgress.vue'
import SaveStatus from '@/components/SaveStatus.vue'
import CaptureSheet from '@/components/CaptureSheet.vue'
import NavIcon, { type NavIconName } from '@/components/ui/NavIcon.vue'
import ToastCard from '@/components/ui/ToastCard.vue'
import { trackVisualViewport } from '@/utils/viewport'
import { openCapture } from '@/utils/capture'

const route = useRoute()
const store = useUrgeStore()
const itemStore = useItemStore()

interface ToastState {
  message: string
  tone: 'success' | 'error'
  actionLabel?: string
  action?: () => void
}

interface AppToastDetail {
  message: string
  tone?: 'success' | 'error'
  actionLabel?: string
  onAction?: () => void
  duration?: number
}

const toast = ref<ToastState | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null

const captureOpen = ref(false)
// 往下看列表时把「+」收起来，免得挡住右侧的操作按钮
const captureHidden = ref(false)
let lastScrollY = 0

const onWindowScroll = () => {
  const y = window.scrollY
  if (y < 32) captureHidden.value = false
  else if (Math.abs(y - lastScrollY) > 8) captureHidden.value = y > lastScrollY
  lastScrollY = y
}

function showToast(state: ToastState, duration: number) {
  toast.value = state
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, duration)
}

const onAppError = (event: Event) => {
  const detail = (event as CustomEvent<string>).detail
  if (!detail) return
  showToast({ message: detail, tone: 'error' }, 4000)
}

const onAppToast = (event: Event) => {
  const detail = (event as CustomEvent<AppToastDetail>).detail
  if (!detail?.message) return
  showToast(
    {
      message: detail.message,
      tone: detail.tone ?? 'success',
      actionLabel: detail.actionLabel,
      action: detail.onAction
    },
    detail.duration ?? 4000
  )
}

const runToastAction = () => {
  const action = toast.value?.action
  if (toastTimer) clearTimeout(toastTimer)
  toast.value = null
  action?.()
}

const onOpenCapture = () => {
  captureOpen.value = true
}

watch(
  () => route.name,
  () => {
    captureOpen.value = false
    captureHidden.value = false
    lastScrollY = 0
  }
)

let stopTrackingViewport: (() => void) | null = null

onMounted(() => {
  stopTrackingViewport = trackVisualViewport()
  window.addEventListener('app-error', onAppError as EventListener)
  window.addEventListener('app-toast', onAppToast as EventListener)
  window.addEventListener('open-capture', onOpenCapture)
  window.addEventListener('scroll', onWindowScroll, { passive: true })
})

onUnmounted(() => {
  stopTrackingViewport?.()
  window.removeEventListener('app-error', onAppError as EventListener)
  window.removeEventListener('app-toast', onAppToast as EventListener)
  window.removeEventListener('open-capture', onOpenCapture)
  window.removeEventListener('scroll', onWindowScroll)
  if (toastTimer) clearTimeout(toastTimer)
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
      return '/items'
    case 'items-project-create':
      if (route.query.from === 'inbox') return '/items/inbox'
      if (route.query.from === 'someday') return '/items?view=someday'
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
const CAPTURE_ROUTE_NAMES = ['home', 'items', 'items-inbox', 'history-overview']

const showCapture = computed(
  () => !isFocusedPage.value && CAPTURE_ROUTE_NAMES.includes(route.name as string)
)

interface NavigationItem {
  to: string
  label: string
  icon: NavIconName
  badge: number
  isActive: boolean
}

const ITEM_ROUTE_NAMES = ['items', 'items-inbox', 'items-project-create', 'items-project-detail']

const navigationItems = computed<NavigationItem[]>(() => {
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
