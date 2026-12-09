<template>
  <div class="animate-page-enter flex flex-col min-h-[calc(100vh-200px)]">
    <div class="mb-6 flex items-end justify-between gap-4">
      <div>
        <p class="eyebrow">全部</p>
        <h2 class="mt-1.5 text-[22px] font-semibold tracking-tight text-calm-900">
          我的念
          <span v-if="store.sortedNians.length > 0" class="ml-1 text-[13px] font-normal text-calm-400">
            {{ store.sortedNians.length }}
          </span>
        </h2>
      </div>
      <button @click="goToNew" class="btn-primary min-h-[40px] px-4 py-2 text-[13px]">
        写一念
      </button>
    </div>

    <div
      v-if="store.sortedNians.length === 0"
      class="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-calm-300 bg-calm-50/40 px-6 py-14 text-center"
    >
      <img :src="diaryImg" alt="" class="mb-5 h-40 w-auto select-none" />
      <p class="text-[15px] text-calm-600">还没有记录</p>
      <p class="mt-1.5 text-[13px] leading-relaxed text-calm-400">
        写下你的第一念，哪怕只有一句话
      </p>
      <button @click="goToNew" class="btn-primary mt-5 px-5 py-2.5 text-[14px]">写一念</button>
    </div>

    <ul v-else class="space-y-3">
      <li
        v-for="nian in store.sortedNians"
        :key="nian.id"
        @click="goToDetail(nian.id)"
        class="card card-hover cursor-pointer p-4"
      >
        <div class="mb-2 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="text-[15px]">{{ moodIcon(nian.mood) }}</span>
            <span class="text-[11px] text-calm-400">{{ formatDate(nian.timestamp) }}</span>
          </div>
          <button
            @click.stop="handleDelete(nian)"
            aria-label="删除这一念"
            class="-mr-2 flex h-9 w-9 items-center justify-center rounded-full text-calm-300 transition-colors hover:bg-calm-100 hover:text-clay-500"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div class="line-clamp-3 text-[15px] leading-relaxed text-calm-700" v-html="nian.content"></div>
        <div v-if="nian.tags.length > 0" class="mt-3 flex flex-wrap gap-1.5">
          <span
            v-for="tag in nian.tags"
            :key="tag"
            class="rounded-full bg-calm-100 px-2 py-0.5 text-[11px] text-calm-600"
          >
            #{{ tag }}
          </span>
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import diaryImg from '@/assets/illustrations/diary.svg'
import { useUrgeStore } from '@/stores/useUrgeStore'
import type { NianMood, Nian } from '@/types'

const router = useRouter()
const store = useUrgeStore()

const moodIcon = (mood: NianMood): string => {
  const map: Record<NianMood, string> = {
    calm: '😌',
    happy: '😊',
    neutral: '😐',
    anxious: '😰',
    sad: '😢',
    angry: '😤'
  }
  return map[mood] || '😐'
}

const formatDate = (ts: number): string => {
  const d = new Date(ts)
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hour = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${month}-${day} ${hour}:${min}`
}

const goToNew = () => {
  router.push('/nian/new')
}

const goToDetail = (id: string) => {
  router.push(`/nian/${id}`)
}

const handleDelete = (nian: Nian) => {
  if (confirm('确定要删除这一念吗？')) {
    store.deleteNian(nian.id)
  }
}
</script>
