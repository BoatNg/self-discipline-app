<template>
  <div class="pt-2">
    <p v-if="itemMissing" class="py-16 text-center text-[14px] text-calm-500" role="alert">
      这条事项已经处理过了
    </p>

    <form v-else class="space-y-5" @submit.prevent="submit">
      <div>
        <label for="project-title" class="field-label">项目名称</label>
        <input
          id="project-title"
          v-model="form.title"
          type="text"
          autocomplete="off"
          placeholder="例如：换房"
          class="field-input"
          :disabled="saving"
        />
      </div>

      <div>
        <label for="project-outcome" class="field-label">做到什么算完？</label>
        <input
          id="project-outcome"
          v-model="form.outcome"
          type="text"
          autocomplete="off"
          placeholder="例如：拿到房产证"
          class="field-input"
          :disabled="saving"
        />
      </div>

      <div>
        <label for="project-next-content" class="field-label">下一个具体动作</label>
        <input
          id="project-next-content"
          v-model="form.nextContent"
          type="text"
          autocomplete="off"
          placeholder="例如：约中介看房"
          class="field-input"
          :disabled="saving"
        />
      </div>

      <div>
        <p class="field-label">什么时候做</p>
        <DateTimePicker
          id="project-next-time"
          v-model="form.nextTime"
          aria-label="下一个动作的时间"
          :disabled="saving"
        />
        <HardTimeCheck
          id="project-next-hard"
          v-model="form.isHardTime"
          class="mt-1"
          :disabled="saving"
        />
      </div>

      <p v-if="errorMessage" class="text-[14px] text-clay-600" role="alert">{{ errorMessage }}</p>

      <button
        type="submit"
        class="btn-primary min-h-[52px] w-full"
        :disabled="saving"
        :aria-busy="saving"
      >
        {{ saving ? '创建中...' : '创建项目' }}
      </button>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useItemStore } from '@/stores/useItemStore'
import DateTimePicker from '@/components/ui/DateTimePicker.vue'
import HardTimeCheck from '@/components/ui/HardTimeCheck.vue'
import { defaultScheduleTimestamp } from '@/utils/scheduleGroups'

const route = useRoute()
const router = useRouter()
const store = useItemStore()

const itemId = computed(() => (typeof route.query.itemId === 'string' ? route.query.itemId : ''))
const from = computed(() => (typeof route.query.from === 'string' ? route.query.from : ''))
const sourceItem = computed(() => (itemId.value ? store.getItem(itemId.value) : undefined))

// itemId 指向的条目必须仍在收件箱或以后再说里
const itemMissing = computed(() => {
  if (!itemId.value) return false
  const item = sourceItem.value
  return !item || (item.status !== 'inbox' && item.status !== 'someday')
})

const form = reactive({
  title: '',
  outcome: '',
  nextContent: '',
  nextTime: defaultScheduleTimestamp(),
  isHardTime: false
})
const saving = ref(false)
const errorMessage = ref('')

// 由条目转项目时，用条目内容预填标题与下一个动作
watch(
  sourceItem,
  (item) => {
    if (!item) return
    if (!form.title) form.title = item.content
    if (!form.nextContent) form.nextContent = item.content
  },
  { immediate: true }
)

function backTarget(): string {
  if (from.value === 'inbox') return '/items/inbox'
  if (from.value === 'someday') return '/items?view=someday'
  return '/items?view=projects'
}

async function submit() {
  if (saving.value) return
  const title = form.title.trim()
  const outcome = form.outcome.trim()
  const nextContent = form.nextContent.trim()
  if (!title) {
    errorMessage.value = '请填写项目名称'
    return
  }
  if (!outcome) {
    errorMessage.value = '请填写做到什么算完'
    return
  }
  if (!nextContent) {
    errorMessage.value = '请填写下一个具体动作'
    return
  }
  const scheduledAt = form.nextTime
  if (!Number.isFinite(scheduledAt)) {
    errorMessage.value = '请为下一个动作选择时间'
    return
  }

  errorMessage.value = ''
  saving.value = true
  try {
    const input = {
      title,
      outcome,
      nextAction: { content: nextContent, scheduledAt, isHardTime: form.isHardTime }
    }
    if (itemId.value) {
      await store.createProjectFromItem(itemId.value, input)
    } else {
      await store.createProject(input)
    }
    await router.push(backTarget())
  } catch (err) {
    errorMessage.value = (err as Error).message || '创建项目失败，请重试'
  } finally {
    saving.value = false
  }
}
</script>
