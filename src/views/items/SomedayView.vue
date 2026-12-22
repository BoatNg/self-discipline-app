<template>
  <div>
    <EmptyState
      v-if="store.somedayItems.length === 0"
      art="dream"
      title="没有以后再说的事"
      hint="想做但现在不做的事，可以先放在这里"
    />

    <ul v-else class="divide-y divide-calm-200">
      <li v-for="item in store.somedayItems" :key="item.id" class="pb-1 pt-4">
        <p class="break-words text-[16px] leading-snug text-calm-900">{{ item.content }}</p>
        <div class="flex gap-5">
          <button type="button" class="btn-text" :disabled="busy" @click="openSchedule(item.id)">
            定个时间
          </button>
          <button type="button" class="btn-text" :disabled="busy" @click="becomeProject(item.id)">
            变成项目
          </button>
          <button
            type="button"
            class="btn-text ml-auto !text-calm-500"
            :disabled="busy"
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
            :disabled="busy"
          />
          <HardTimeCheck v-model="scheduleHard" :disabled="busy" />
          <div class="flex gap-2">
            <button
              type="button"
              class="btn-secondary flex-1"
              :disabled="busy"
              @click="schedulingId = null"
            >
              取消
            </button>
            <button
              type="button"
              class="btn-primary flex-1"
              :disabled="busy"
              @click="confirmSchedule(item.id)"
            >
              放进日程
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

const router = useRouter()
const store = useItemStore()

const schedulingId = ref<string | null>(null)
const scheduleValue = ref(defaultScheduleTimestamp())
const scheduleHard = ref(false)
const busy = ref(false)
const error = ref('')

function openSchedule(id: string) {
  schedulingId.value = id
  scheduleValue.value = defaultScheduleTimestamp()
  scheduleHard.value = false
  error.value = ''
}

async function withBusy(action: () => Promise<unknown>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (err) {
    error.value = (err as Error).message || '操作失败，请重试'
  } finally {
    busy.value = false
  }
}

async function confirmSchedule(id: string) {
  const ts = scheduleValue.value
  if (!Number.isFinite(ts)) {
    error.value = '请选择计划时间'
    return
  }
  await withBusy(async () => {
    await store.scheduleItem(id, ts, { isHardTime: scheduleHard.value })
    schedulingId.value = null
  })
}

function becomeProject(id: string) {
  void router.push({ path: '/items/project/create', query: { itemId: id, from: 'someday' } })
}

async function removeItem(id: string) {
  await withBusy(() => store.dropItem(id))
}
</script>
