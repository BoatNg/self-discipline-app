<template>
  <div class="pt-2">
    <EmptyState
      v-if="store.inboxCount === 0"
      art="clear"
      title="收件箱清空了"
      hint="每条都有了去处"
    >
      <router-link to="/items" class="btn-primary">去日程</router-link>
    </EmptyState>

    <template v-else>
      <p class="mb-2 text-[13px] text-calm-500">逐条安排去处，或点右下角 + 继续记</p>

      <p v-if="error" class="mb-3 text-[14px] text-clay-600" role="alert">{{ error }}</p>

      <ul class="divide-y divide-calm-200">
        <li v-for="item in store.inboxItems" :key="item.id" class="py-3">
          <div class="flex items-start gap-3">
            <button
              type="button"
              class="tick mt-0.5 shrink-0"
              :aria-label="`完成：${item.content}`"
              :disabled="isPending(item.id)"
              :aria-busy="isPending(item.id, 'complete')"
              @click="completeItem(item)"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="3"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="m5 12.5 4.5 4.5L19 7.5" />
              </svg>
            </button>

            <div class="min-w-0 flex-1">
              <p class="break-words text-[16px] leading-snug text-calm-900">{{ item.content }}</p>

              <div class="mt-2 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  class="action-chip"
                  :class="{ 'action-chip-active': isPanelOpen(item.id, 'schedule') }"
                  :disabled="isPending(item.id)"
                  :aria-expanded="isPanelOpen(item.id, 'schedule')"
                  @click="openPanel(item.id, 'schedule')"
                >
                  定时间
                </button>
                <button
                  type="button"
                  class="action-chip"
                  :class="{ 'action-chip-active': isPanelOpen(item.id, 'delegate') }"
                  :disabled="isPending(item.id)"
                  :aria-expanded="isPanelOpen(item.id, 'delegate')"
                  @click="openPanel(item.id, 'delegate')"
                >
                  委派
                </button>
                <button
                  type="button"
                  class="action-chip"
                  :disabled="isPending(item.id)"
                  @click="toProject(item)"
                >
                  变成项目
                </button>
                <button
                  type="button"
                  class="action-chip"
                  :disabled="isPending(item.id)"
                  :aria-busy="isPending(item.id, 'someday')"
                  @click="toSomeday(item)"
                >
                  以后再说
                </button>
                <button
                  type="button"
                  class="action-chip action-chip-danger"
                  :disabled="isPending(item.id)"
                  :aria-busy="isPending(item.id, 'drop')"
                  @click="removeItem(item)"
                >
                  删除
                </button>
              </div>
            </div>
          </div>

          <!-- 行内定时间面板 -->
          <form
            v-if="isPanelOpen(item.id, 'schedule')"
            class="mt-3 space-y-2.5 rounded-2xl border border-calm-200 bg-white p-3"
            @submit.prevent="submitSchedule(item)"
          >
            <p class="text-[13px] font-medium text-calm-700">什么时候做？</p>
            <DateTimePicker
              id="inbox-schedule-time"
              v-model="scheduleValue"
              aria-label="计划时间"
              :disabled="isPending(item.id)"
            />
            <HardTimeCheck
              id="inbox-schedule-hard"
              v-model="scheduleHard"
              :disabled="isPending(item.id)"
            />
            <div class="flex gap-2">
              <button
                type="submit"
                class="btn-primary min-h-[44px] flex-1 text-[15px]"
                :disabled="isPending(item.id)"
                :aria-busy="isPending(item.id, 'schedule')"
              >
                {{ isPending(item.id, 'schedule') ? '保存中...' : '加入日程' }}
              </button>
              <button
                type="button"
                class="btn-secondary px-4"
                :disabled="isPending(item.id)"
                @click="closePanel"
              >
                取消
              </button>
            </div>
          </form>

          <!-- 行内委派面板 -->
          <form
            v-if="isPanelOpen(item.id, 'delegate')"
            class="mt-3 space-y-2.5 rounded-2xl border border-calm-200 bg-white p-3"
            @submit.prevent="submitDelegate(item)"
          >
            <p class="text-[13px] font-medium text-calm-700">交给谁，什么时候跟进？</p>
            <input
              id="inbox-waiting-for"
              v-model="waitingFor"
              type="text"
              autocomplete="off"
              aria-label="跟进对象"
              placeholder="例如：张三"
              class="field-input"
              :disabled="isPending(item.id)"
            />
            <DateTimePicker
              id="inbox-followup-time"
              v-model="followUpValue"
              aria-label="跟进时间"
              :disabled="isPending(item.id)"
            />
            <div class="flex gap-2">
              <button
                type="submit"
                class="btn-primary min-h-[44px] flex-1 text-[15px]"
                :disabled="isPending(item.id)"
                :aria-busy="isPending(item.id, 'delegate')"
              >
                {{ isPending(item.id, 'delegate') ? '保存中...' : '记下跟进' }}
              </button>
              <button
                type="button"
                class="btn-secondary px-4"
                :disabled="isPending(item.id)"
                @click="closePanel"
              >
                取消
              </button>
            </div>
          </form>
        </li>
      </ul>
    </template>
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
import { notifyError, notifyToast } from '@/utils/notify'
import { usePending } from '@/composables/usePending'
import type { Item } from '@/types'

type PanelMode = 'schedule' | 'delegate'

const router = useRouter()
const store = useItemStore()

const activePanel = ref<{ itemId: string; mode: PanelMode } | null>(null)
const { isPending, run } = usePending()
const error = ref('')
const scheduleValue = ref(defaultScheduleTimestamp())
const scheduleHard = ref(false)
const waitingFor = ref('')
const followUpValue = ref(defaultScheduleTimestamp())

function isPanelOpen(itemId: string, mode: PanelMode): boolean {
  return activePanel.value?.itemId === itemId && activePanel.value.mode === mode
}

function resetPanelFields() {
  error.value = ''
  scheduleValue.value = defaultScheduleTimestamp()
  scheduleHard.value = false
  waitingFor.value = ''
  followUpValue.value = defaultScheduleTimestamp()
}

function openPanel(itemId: string, mode: PanelMode) {
  if (isPending(itemId)) return
  if (isPanelOpen(itemId, mode)) {
    activePanel.value = null
    return
  }
  activePanel.value = { itemId, mode }
  resetPanelFields()
}

function closePanel() {
  const current = activePanel.value
  if (current && isPending(current.itemId)) return
  activePanel.value = null
  error.value = ''
}

/** 保存成功后收起这一条的面板；等待期间用户可能已经展开了别的条目，那就别动 */
function closePanelOf(itemId: string) {
  if (activePanel.value?.itemId === itemId) activePanel.value = null
}

/**
 * 对一条事项发起云端操作。同一条还在保存时再点直接忽略，
 * 其他条目照常可以处理——网络慢时不至于整页都点不动。
 */
async function act(
  itemId: string,
  action: string,
  work: () => Promise<unknown>,
  fallback: string
): Promise<boolean> {
  let ok = false
  await run(
    itemId,
    async () => {
      error.value = ''
      try {
        await work()
        ok = true
      } catch (err) {
        error.value = (err as Error).message || fallback
      }
    },
    action
  )
  return ok
}

async function undoComplete(itemId: string) {
  try {
    await store.uncompleteItem(itemId)
    notifyToast('已撤销，事项回到收件箱', { tone: 'success' })
  } catch (err) {
    notifyError(err, '撤销失败，请稍后重试')
  }
}

async function completeItem(item: Item) {
  const ok = await act(
    item.id,
    'complete',
    () => store.completeItem(item.id),
    '完成事项失败，请重试'
  )
  if (!ok) return
  closePanelOf(item.id)
  notifyToast(`已完成「${item.content}」`, {
    tone: 'success',
    actionLabel: '撤销',
    duration: 6000,
    onAction: () => {
      void undoComplete(item.id)
    }
  })
}

async function toSomeday(item: Item) {
  const ok = await act(
    item.id,
    'someday',
    () => store.moveToSomeday(item.id),
    '移到以后再说失败，请重试'
  )
  if (ok) closePanelOf(item.id)
}

async function removeItem(item: Item) {
  const ok = await act(item.id, 'drop', () => store.dropItem(item.id), '删除事项失败，请重试')
  if (ok) closePanelOf(item.id)
}

function toProject(item: Item) {
  if (isPending(item.id)) return
  void router.push({
    path: '/items/project/create',
    query: { itemId: item.id, from: 'inbox' }
  })
}

async function submitSchedule(item: Item) {
  if (isPending(item.id)) return
  const ts = scheduleValue.value
  if (!Number.isFinite(ts)) {
    error.value = '请选择计划时间'
    return
  }
  const isHardTime = scheduleHard.value
  const ok = await act(
    item.id,
    'schedule',
    () => store.scheduleItem(item.id, ts, { isHardTime }),
    '加入日程失败，请重试'
  )
  if (ok) closePanelOf(item.id)
}

async function submitDelegate(item: Item) {
  if (isPending(item.id)) return
  const person = waitingFor.value.trim()
  if (!person) {
    error.value = '请填写跟进对象'
    return
  }
  const ts = followUpValue.value
  if (!Number.isFinite(ts)) {
    error.value = '请选择跟进时间'
    return
  }
  const ok = await act(
    item.id,
    'delegate',
    () => store.delegateItem(item.id, person, ts),
    '记下跟进失败，请重试'
  )
  if (ok) closePanelOf(item.id)
}
</script>

<style scoped>
.action-chip {
  @apply inline-flex min-h-[36px] items-center rounded-full border border-calm-200 bg-white px-3
         text-[13px] leading-none text-calm-600 transition-colors duration-150
         active:border-primary-300 active:bg-primary-50 active:text-primary-800
         disabled:opacity-45;
}

.action-chip-active {
  @apply border-primary-300 bg-primary-50 text-primary-800;
}

.action-chip-danger {
  @apply text-clay-600 active:border-clay-200 active:bg-clay-50;
}
</style>
