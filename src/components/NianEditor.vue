<template>
  <div class="nian-editor flex min-h-0 flex-1 flex-col">
    <div
      v-if="showToolbar"
      class="flex items-center gap-1 border-b border-calm-200/70 bg-white px-2.5 py-1.5"
    >
      <div ref="blockMenuRef" class="relative">
        <button
          @click="showBlockMenu = !showBlockMenu"
          aria-label="插入内容块"
          class="flex h-7 w-7 items-center justify-center rounded-md text-[15px] leading-none transition-colors"
          :class="showBlockMenu ? 'bg-calm-100 text-calm-800' : 'text-calm-600 hover:bg-calm-100'"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>

        <div
          v-if="showBlockMenu"
          class="absolute left-0 top-full z-20 mt-1 w-44 overflow-hidden rounded-xl border border-calm-200 bg-white py-1 shadow-[0_8px_24px_rgba(16,24,40,0.10)]"
        >
          <button
            v-for="item in blockMenuItems"
            :key="item.label"
            @click="runBlockItem(item.run)"
            class="flex w-full items-center justify-between px-3 py-2 text-[13px] text-calm-700 transition-colors hover:bg-calm-50"
          >
            <span>{{ item.label }}</span>
            <span class="text-[11px] text-calm-400">{{ item.hint }}</span>
          </button>
        </div>
      </div>

      <div class="flex items-center gap-0.5 rounded-lg bg-calm-50 p-0.5">
      <button
        @click="toggleBold"
        aria-label="加粗"
        class="flex h-7 w-7 items-center justify-center rounded-md text-[13px] font-bold transition-colors"
        :class="editor?.isActive('bold') ? 'bg-primary-50 text-primary-700' : 'text-calm-600 hover:bg-calm-100'"
      >
        B
      </button>
      <button
        @click="toggleItalic"
        aria-label="斜体"
        class="flex h-7 w-7 items-center justify-center rounded-md text-[13px] italic transition-colors"
        :class="editor?.isActive('italic') ? 'bg-primary-50 text-primary-700' : 'text-calm-600 hover:bg-calm-100'"
      >
        I
      </button>

      </div>

      <div class="ml-1 flex items-center gap-0.5 rounded-lg bg-calm-50 p-0.5">
      <button
        @click="toggleBulletList"
        aria-label="列表"
        class="flex h-7 w-7 items-center justify-center rounded-md transition-colors"
        :class="editor?.isActive('bulletList') ? 'bg-primary-50 text-primary-700' : 'text-calm-600 hover:bg-calm-100'"
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true">
          <circle cx="5" cy="7" r="1.4" fill="currentColor" stroke="none" />
          <circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" />
          <circle cx="5" cy="17" r="1.4" fill="currentColor" stroke="none" />
          <path d="M9.5 7h10M9.5 12h10M9.5 17h10" />
        </svg>
      </button>
      <button
        @click="toggleBlockquote"
        aria-label="引用"
        class="flex h-7 w-7 items-center justify-center rounded-md transition-colors"
        :class="editor?.isActive('blockquote') ? 'bg-primary-50 text-primary-700' : 'text-calm-600 hover:bg-calm-100'"
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 7c-2.5.8-4 2.8-4 5.5V17h4v-4H6.5c0-1.8.8-3 2.5-3.6V7Z" />
          <path d="M18 7c-2.5.8-4 2.8-4 5.5V17h4v-4h-2.5c0-1.8.8-3 2.5-3.6V7Z" />
        </svg>
      </button>

      </div>

      <div class="flex-1"></div>
      <span class="pr-1 text-[11px] tabular-nums text-calm-400">{{ wordCount }} 字</span>
    </div>
    <editor-content
      :editor="editor"
      class="prose min-h-[200px] max-w-none flex-1 px-6 py-5 text-[16px] leading-[1.9] focus:outline-none"
      :class="{ 'rounded-xl border border-calm-200': !showToolbar }"
    />
    <div v-if="showFooter" class="flex items-center gap-2 border-t border-calm-200 bg-white px-3 py-2">
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        <input
          v-model="tagInput"
          @keydown.enter.prevent="addTag"
          placeholder="添加标签"
          class="min-w-0 flex-1 rounded-lg border-0 bg-calm-100 px-3 py-2 text-[13px] text-calm-800 placeholder:text-calm-400 focus:bg-white focus:outline-none focus:ring-1 focus:ring-primary-300"
        />
        <button
          v-if="tagInput"
          @click="addTag"
          class="shrink-0 rounded-lg px-2 py-1 text-[12px] text-primary-600 hover:bg-primary-50"
        >
          添加
        </button>
        <span
          v-for="tag in tags"
          :key="tag"
          class="inline-flex shrink-0 items-center gap-1 rounded-md bg-primary-50 px-2 py-1 text-[11px] text-primary-700"
        >
          #{{ tag }}
          <button @click="removeTag(tag)" class="text-primary-400 hover:text-primary-700">
            &times;
          </button>
        </span>
      </div>

      <div class="mx-1 h-5 w-px shrink-0 bg-calm-200"></div>

      <div class="flex shrink-0 items-center">
        <button
          v-for="m in moodOptions"
          :key="m.value"
          @click="selectedMood = m.value"
          class="flex h-8 w-8 items-center justify-center rounded-full transition-all"
          :class="selectedMood === m.value ? 'bg-primary-100' : 'hover:bg-calm-100'"
          :title="m.label"
          :aria-label="m.label"
        >
          <span
            class="leading-none transition-transform"
            :class="selectedMood === m.value ? 'scale-110 text-[19px]' : 'text-[17px]'"
          >
            {{ m.icon }}
          </span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed, onMounted, onBeforeUnmount } from 'vue'
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import CharacterCount from '@tiptap/extension-character-count'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import type { NianMood } from '@/types'

const props = defineProps<{
  modelValue: string
  mood?: NianMood
  tags?: string[]
  showToolbar?: boolean
  showFooter?: boolean
  placeholder?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:mood': [value: NianMood]
  'update:tags': [value: string[]]
}>()

const selectedMood = ref<NianMood>(props.mood || 'neutral')
const showBlockMenu = ref(false)
const blockMenuRef = ref<HTMLElement | null>(null)

const onDocumentClick = (event: MouseEvent) => {
  if (!showBlockMenu.value) return
  const target = event.target as Node
  if (blockMenuRef.value && !blockMenuRef.value.contains(target)) showBlockMenu.value = false
}

onMounted(() => document.addEventListener('click', onDocumentClick))
const localTags = ref<string[]>(props.tags ? [...props.tags] : [])
const tagInput = ref('')

// 双向绑定回环保护：父组件同步过来的值不要再 emit 回去，
// 否则「父级换数组 → 子级复制 → emit → 父级再换数组」会无限循环把页面卡死。
let syncingFromParent = false
let applyingExternalContent = false

const moodOptions = [
  { value: 'calm' as NianMood, label: '平静', icon: '😌' },
  { value: 'happy' as NianMood, label: '开心', icon: '😊' },
  { value: 'neutral' as NianMood, label: '一般', icon: '😐' },
  { value: 'anxious' as NianMood, label: '焦虑', icon: '😰' },
  { value: 'sad' as NianMood, label: '难过', icon: '😢' },
  { value: 'angry' as NianMood, label: '生气', icon: '😤' }
]

watch(selectedMood, (v) => {
  if (v !== props.mood) emit('update:mood', v)
})

watch(
  localTags,
  (v) => {
    if (syncingFromParent) return
    const parent = props.tags || []
    if (v.length === parent.length && v.every((t, i) => t === parent[i])) return
    emit('update:tags', [...v])
  },
  { deep: true }
)

const editor = useEditor({
  content: props.modelValue || '',
  extensions: [
    StarterKit,
    Placeholder.configure({
      placeholder: props.placeholder || '写下此刻的念头、忍住的一次，或一句反思……'
    }),
    CharacterCount.configure({
      limit: 5000
    }),
    TaskList,
    TaskItem.configure({ nested: true })
  ],
  onUpdate: ({ editor }) => {
    if (applyingExternalContent) return
    emit('update:modelValue', editor.getHTML())
  }
})

watch(
  () => props.modelValue,
  (val) => {
    if (editor.value && val !== editor.value.getHTML()) {
      applyingExternalContent = true
      try {
        editor.value.commands.setContent(val || '')
      } finally {
        applyingExternalContent = false
      }
    }
  }
)

watch(
  () => props.tags,
  (val) => {
    if (!val || syncingFromParent) return
    const current = localTags.value
    if (val.length === current.length && val.every((t, i) => t === current[i])) return
    syncingFromParent = true
    try {
      localTags.value = [...val]
    } finally {
      syncingFromParent = false
    }
  },
  { deep: true }
)

watch(
  () => props.mood,
  (val) => {
    if (val && val !== selectedMood.value) selectedMood.value = val
  }
)

const wordCount = computed(() => {
  if (!editor.value) return 0
  const text = editor.value.getText()
  return text.replace(/\s/g, '').length
})

const addTag = () => {
  const t = tagInput.value.trim()
  if (t && !localTags.value.includes(t)) {
    localTags.value.push(t)
  }
  tagInput.value = ''
}

const removeTag = (tag: string) => {
  localTags.value = localTags.value.filter((t) => t !== tag)
}

const toggleBold = () => editor.value?.chain().focus().toggleBold().run()
const toggleItalic = () => editor.value?.chain().focus().toggleItalic().run()
const toggleBulletList = () => editor.value?.chain().focus().toggleBulletList().run()
const toggleBlockquote = () => editor.value?.chain().focus().toggleBlockquote().run()
const toggleTaskList = () => editor.value?.chain().focus().toggleTaskList().run()
const toggleCodeBlock = () => editor.value?.chain().focus().toggleCodeBlock().run()
const insertDivider = () => editor.value?.chain().focus().setHorizontalRule().run()
const insertHeading = () => editor.value?.chain().focus().toggleHeading({ level: 2 }).run()

const blockMenuItems = [
  { label: '标题', hint: 'H2', run: insertHeading },
  { label: '待办清单', hint: '☑', run: toggleTaskList },
  { label: '代码块', hint: '</>', run: toggleCodeBlock },
  { label: '分割线', hint: '—', run: insertDivider }
]

const runBlockItem = (run: () => void) => {
  showBlockMenu.value = false
  run()
}

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick)
  editor.value?.destroy()
})
</script>

<style scoped>
.nian-editor :deep(.ProseMirror) {
  outline: none;
  min-height: 160px;
  line-height: 1.85;
  font-size: 16px;
  color: #403f3a;
}

.nian-editor :deep(.ProseMirror p) {
  margin: 0.5em 0;
}

.nian-editor :deep(.ProseMirror p.is-editor-empty:first-child::before) {
  content: attr(data-placeholder);
  float: left;
  color: #94a3b8;
  pointer-events: none;
  height: 0;
}

.nian-editor :deep(.ProseMirror h1) {
  font-size: 1.5rem;
  font-weight: 700;
  margin: 0.8em 0 0.4em;
  color: #1e293b;
}

.nian-editor :deep(.ProseMirror h2) {
  font-size: 1.25rem;
  font-weight: 600;
  margin: 0.6em 0 0.3em;
  color: #1e293b;
}

.nian-editor :deep(.ProseMirror h3) {
  font-size: 1.1rem;
  font-weight: 600;
  margin: 0.5em 0 0.3em;
  color: #1e293b;
}

.nian-editor :deep(.ProseMirror ul),
.nian-editor :deep(.ProseMirror ol) {
  padding-left: 1.5em;
  margin: 0.5em 0;
}

.nian-editor :deep(.ProseMirror li) {
  margin: 0.2em 0;
}

.nian-editor :deep(.ProseMirror blockquote) {
  border-left: 3px solid #cbd5e1;
  padding-left: 1em;
  margin: 0.8em 0;
  color: #64748b;
  font-style: italic;
}

.nian-editor :deep(.ProseMirror strong) {
  font-weight: 600;
}

.nian-editor :deep(.ProseMirror em) {
  font-style: italic;
}
.nian-editor :deep(.ProseMirror ul[data-type='taskList']) {
  list-style: none;
  padding-left: 0.15rem;
}

.nian-editor :deep(.ProseMirror ul[data-type='taskList'] li) {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}

.nian-editor :deep(.ProseMirror ul[data-type='taskList'] li > label) {
  margin-top: 0.42em;
  flex: none;
}

.nian-editor :deep(.ProseMirror ul[data-type='taskList'] input[type='checkbox']) {
  width: 15px;
  height: 15px;
  accent-color: #2f8f73;
}

.nian-editor :deep(.ProseMirror hr) {
  margin: 1.4em 0;
  border: 0;
  border-top: 1px solid #e3e6e4;
}

.scrollbar-none {
  scrollbar-width: none;
}

.scrollbar-none::-webkit-scrollbar {
  display: none;
}
</style>