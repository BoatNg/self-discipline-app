<template>
  <div>
    <EmptyState
      v-if="store.somedayItems.length === 0"
      art="dream"
      title="没有以后再说的事"
      hint="想做的，先放这里"
    />

    <ul v-else class="divide-y divide-calm-200">
      <li v-for="item in store.somedayItems" :key="item.id" class="pb-1 pt-4">
        <p class="break-words text-[16px] leading-snug text-calm-900">{{ item.content }}</p>
        <div class="flex gap-5">
          <button
            type="button"
            class="btn-text"
            :disabled="isPending(item.id)"
            @click="openSchedule(item.id)"
          >
            定个时间
          </button>
          <button
            type="button"
            class="btn-text"
            :disabled="isPending(item.id)"
            @click="becomeProject(item.id)"
          >
            变成项目
          </button>
          <button
            type="button"
            class="btn-text ml-auto !text-calm-500"
            :disabled="isPending(item.id)"
            :aria-busy="isPending(item.id, 'drop')"
            @click="removeItem(item.id)"
          >
            删除
          </button>
        </div>

        <div v-if="schedulingId === item.id" class="space-y-2 pb-4 pt-1">
          <DateTimePicker
            :id="`someday-time-${item.id}`"
            v-model="scheduleValue"
            aria-label="放进日程的时间"
            :disabled="isPending(item.id)"
          />
          <HardTimeCheck v-model="scheduleHard" :disabled="isPending(item.id)" />
          <div class="flex gap-2">
            <button
              type="button"
              class="btn-secondary flex-1"
              :disabled="isPending(item.id)"
              @click="schedulingId = null"
            >
              取消
            </button>
            <button
              type="button"
              class="btn-primary flex-1"
              :disabled="isPending(item.id)"
              :aria-busy="isPending(item.id, 'schedule')"
              @click="confirmSchedule(item.id)"
            >
              {{ isPending(item.id, 'schedule') ? '保存中...' : '放进日程' }}
            </button>
          </div>
        </div>
      </li>
    </ul>

    <p v-if="error" class="mt-3 text-[14px] text-clay-600" role="alert">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useItemStore } from '@/stores/useItemStore'
import EmptyState from '@/components/ui/EmptyState.vue'
import DateTimePicker from '@/components/ui/DateTimePicker.vue'
import HardTimeCheck from '@/components/ui/HardTimeCheck.vue'
import { defaultScheduleTimestamp } from '@/utils/scheduleGroups'
import { usePending } from '@/composables/usePending'
import { notifyUndoable } from '@/utils/undoToast'

const router = useRouter()
const store = useItemStore()

const schedulingId = ref<string | null>(null)
const scheduleValue = ref(defaultScheduleTimestamp())
const scheduleHard = ref(false)
const { isPending, run } = usePending()
const error = ref('')

function openSchedule(id: string) {
  if (isPending(id)) return
  schedulingId.value = id
  scheduleValue.value = defaultScheduleTimestamp()
  scheduleHard.value = false
  error.value = ''
}

/** 同一条还在保存时忽略连点，其他条照常可点 */
async function withPending(id: string, action: string, work: () => Promise<unknown>) {
  await run(
    id,
    async () => {
      error.value = ''
      try {
        await work()
      } catch (err) {
        error.value = (err as Error).message || '操作失败，请重试'
      }
    },
    action
  )
}

async function confirmSchedule(id: string) {
  const ts = scheduleValue.value
  if (!Number.isFinite(ts)) {
    error.value = '请选择计划时间'
    return
  }
  const isHardTime = scheduleHard.value
  await withPending(id, 'schedule', async () => {
    await store.scheduleItem(id, ts, { isHardTime })
    if (schedulingId.value === id) schedulingId.value = null
  })
}

function becomeProject(id: string) {
  if (isPending(id)) return
  void router.push({ path: '/items/project/create', query: { itemId: id, from: 'someday' } })
}

async function removeItem(id: string) {
  const content = store.getItem(id)?.content ?? ''
  await withPending(id, 'drop', async () => {
    notifyUndoable(`已删除「${content}」`, await store.dropItem(id))
  })
}
</script>
