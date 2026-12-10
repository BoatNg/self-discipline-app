<template>
  <div class="animate-page-enter flex min-h-[calc(100vh-120px)] flex-col">
    <div class="mb-3 flex items-center justify-between gap-4 border-b border-calm-200/80 pb-3">
      <button
        @click="goBack"
        class="-ml-2 flex min-h-[44px] items-center gap-1.5 px-2 text-[14px] text-calm-500 transition-colors hover:text-calm-800"
      >
        <svg
          width="16"
          height="16"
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
        返回
      </button>
      <div class="flex items-center gap-3">
        <button
          v-if="isEditing"
          @click="handleDelete"
          class="min-h-[44px] px-1 text-[14px] text-calm-400 transition-colors hover:text-clay-500"
        >
          删除
        </button>
        <button @click="handleSave" class="btn-primary min-h-[40px] px-5 py-2 text-[14px]">
          {{ isEditing ? '保存' : '写下' }}
        </button>
      </div>
    </div>

    <div class="card flex flex-1 flex-col overflow-hidden p-0">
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