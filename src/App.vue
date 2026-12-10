<template>
  <div class="min-h-screen bg-calm-50" style="overscroll-behavior: none">
    <header
      v-if="showHeader"
      class="sticky top-0 z-10 bg-calm-50 border-b border-calm-200/80 safe-top"
    >
      <div class="mx-auto flex w-full max-w-2xl items-baseline justify-between px-5 py-3.5">
        <h1 class="text-[17px] font-semibold tracking-tight text-calm-900">{{ currentTitle }}</h1>
        <span v-if="route.name !== 'home'" class="text-[12px] text-calm-400">一念</span>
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
      class="fixed bottom-0 left-0 right-0 bg-calm-50 border-t border-calm-200 navigation-safe nav-height-safe"
    >
      <div class="mx-auto flex w-full max-w-2xl justify-around items-stretch">
        <router-link
          v-for="item in navigationItems"
          :key="item.to"
          :to="item.to"
          class="flex flex-col items-center justify-center gap-1 w-20 min-h-[52px] py-2.5 transition-colors duration-200"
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
            v-else-if="item.icon === 'pen'"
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
            <path d="M4 20h4L18.5 9.5a2.83 2.83 0 0 0-4-4L4 16v4Z" />
            <path d="M13.5 6.5 17.5 10.5" />
          </svg>
          <svg
            v-else-if="item.icon === 'chart'"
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
            <path d="M4 20V11" />
            <path d="M10 20V5" />
            <path d="M16 20v-6" />
            <path d="M22 20H2" />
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
        </router-link>
      </div>
    </nav>

    <!-- 云同步提示条（隐藏中） -->
    <div
      v-if="CLOUD_ENABLED && cloudNotice"
      class="fixed top-0 left-0 right-0 z-50 bg-clay-50 border-b border-clay-200 px-4 py-2 safe-top"
    >
      <div class="container mx-auto flex items-center justify-between text-sm text-clay-600">
        <span>☁️ {{ cloudNotice }}</span>
        <button class="ml-3 text-clay-500" @click="cloudNotice = ''">✕</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { CLOUD_ENABLED } from '@/config/features'
import { useCloudStore } from '@/stores/useCloudStore'

const route = useRoute()
const store = useUrgeStore()
const cloudStore = useCloudStore()

const cloudNotice = ref('')

const onAuthError = (event: Event) => {
  const detail = (event as CustomEvent<string>).detail
  if (detail) cloudNotice.value = detail
}

onMounted(() => {
  if (CLOUD_ENABLED) void cloudStore.init()
  window.addEventListener('cloud-auth-error', onAuthError as EventListener)
})

onUnmounted(() => {
  window.removeEventListener('cloud-auth-error', onAuthError as EventListener)
})

const currentTitle = computed(() => {
  return (route.meta.title as string) || '一念'
})

// 写作页有自己的顶栏，隐藏全局 header 与底部导航，减少干扰
const isWriting = computed(() => route.name === 'nian-detail')

const showHeader = computed(() => {
  return !store.isInIntervention && route.name !== 'intervention' && !isWriting.value
})

const showNavigation = computed(() => {
  return !store.isInIntervention && route.name !== 'intervention' && !isWriting.value
})

const navigationItems = computed(() => {
  return [
    {
      to: '/',
      label: '首页',
      icon: 'home',
      isActive: route.name === 'home'
    },
    {
      to: '/nian',
      label: '念',
      icon: 'pen',
      isActive: route.name === 'nian' || route.name === 'nian-detail'
    },
    {
      to: '/history',
      label: '记录',
      icon: 'chart',
      isActive: route.name === 'history' || route.name === 'history-detail'
    },
    {
      to: '/settings',
      label: '设置',
      icon: 'settings',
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
