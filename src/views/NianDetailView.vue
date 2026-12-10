<template>
  <div class="animate-page-enter flex min-h-[calc(100vh-120px)] flex-col">
    <div class="mb-3 flex items-center justify-between gap-2 pb-2">
      <button
        @click="goBack"
        aria-label="返回"
        class="-ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-calm-500 transition-colors hover:bg-calm-100 hover:text-calm-800"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M15 6l-6 6 6 6" />
        </svg>
      </button>

      <div class="min-w-0 flex-1 text-center">
        <p class="truncate text-[14px] font-medium tracking-tight text-calm-800">
          {{ isEditing ? '编辑一念' : '写一念' }}
        </p>
        <p class="mt-0.5 text-[11px] text-calm-400">{{ dateText }}</p>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <button
          v-if="isEditing"
          @click="handleDelete"
          class="flex h-10 items-center px-2 text-[13px] text-calm-400 transition-colors hover:text-clay-500"
        >
          删除
        </button>
        <button @click="handleSave" class="btn-primary h-10 px-5 text-[13px]">
          {{ isEditing ? '保存' : '写下' }}
        </button>
      </div>
    </div>

    <div
      class="flex flex-1 flex-col overflow-hidden rounded-2xl border border-calm-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.03)]"
    >
      <NianEditor
        v-model="content"
        v-model:mood="mood"
        v-model:tags="tags"
        :showToolbar="true"
        :showFooter="true"
        placeholder="记录下此刻的感悟、经验、思考……"
      />
    </div>

    <div v-if="showSaved" class="fixed bottom-24 left-1/2 -translate-x-1/2 bg-calm-800 text-white px-4 py-2 rounded-lg text-sm animate-fade-in">
      {{ isEditing ? '已保存' : '已写下这一念' }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import NianEditor from '@/components/NianEditor.vue'
import type { NianMood } from '@/types'

const route = useRoute()
const router = useRouter()
const store = useUrgeStore()

const today = new Date()
const dateText = `${today.getMonth() + 1} 月 ${today.getDate()} 日 · ${today.toLocaleDateString(
  'zh-CN',
  { weekday: 'short' }
)}`

const isEditing = ref(false)
const nianId = ref<string | null>(null)
const content = ref('')
const mood = ref<NianMood>('neutral')
const tags = ref<string[]>([])
const showSaved = ref(false)

onMounted(() => {
  const id = route.params.id as string
  if (id && id !== 'new') {
    const nian = store.getNian(id)
    if (nian) {
      isEditing.value = true
      nianId.value = nian.id
      content.value = nian.content
      mood.value = nian.mood
      tags.value = [...nian.tags]
    } else {
      router.replace('/nian/new')
    }
  }
})

const goBack = () => {
  router.push('/nian')
}

const handleSave = () => {
  const text = content.value.trim()
  if (!text || text === '<p></p>') {
    alert('写点什么吧')
    return
  }

  if (isEditing.value && nianId.value) {
    store.updateNian(nianId.value, { content: text, mood: mood.value, tags: [...tags.value] })
  } else {
    store.addNian(text, mood.value, [...tags.value])
  }
  showSavedToast()
  setTimeout(() => router.push('/nian'), 800)
}

const handleDelete = () => {
  if (!nianId.value) return
  if (confirm('确定要删除这一念吗？')) {
    store.deleteNian(nianId.value)
    router.push('/nian')
  }
}

const showSavedToast = () => {
  showSaved.value = true
  setTimeout(() => { showSaved.value = false }, 2000)
}
</script>

<style scoped>
.animate-fade-in {
  animation: fadeIn 0.3s ease;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translate(-50%, 10px); }
  to { opacity: 1; transform: translate(-50%, 0); }
}
</style>