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
      <p class="mb-3 text-[13px] text-calm-500">
        <span class="font-medium tabular-nums text-calm-700">{{ store.inboxCount }} 条</span
        >待处理，逐条安排去处
      </p>

      <p v-if="error" class="mb-3 text-[14px] text-clay-600" role="alert">{{ error }}</p>

      <!-- 一次处理一条：当前这条展开成卡片，其余只露一行，点一下切过去 -->
      <ul>
        <li
          v-for="item in store.inboxItems"
          :key="item.id"
          class="inbox-row"
          :class="{ 'is-current': item.id === currentId }"
        >
          <div class="flex items-start gap-3">
            <button
              type="button"
              class="tick mt-px shrink-0"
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

            <button
              type="button"
              class="min-w-0 flex-1 text-left text-[16px] leading-snug"
              :class="
                item.id === currentId ? 'break-words text-calm-900' : 'line-clamp-2 text-calm-700'
              "
              :aria-expanded="item.id === currentId"
              @click="focusItem(item.id)"
            >
              {{ item.content }}
            </button>
          </div>

          <template v-if="item.id === currentId">
            <div class="mt-3 grid grid-cols-5 gap-1" role="group" aria-label="安排去处">
              <button
                v-for="action in ACTIONS"
                :key="action.key"
                type="button"
                class="action-tile"
                :class="{
                  'is-active': isActionActive(item.id, action.key),
                  'is-danger': action.key === 'drop'
                }"
                :disabled="isPending(item.id)"
                :aria-busy="isPending(item.id, action.key)"
                :aria-expanded="
                  isPanelAction(action.key) ? isPanelOpen(item.id, action.key) : undefined
                "
                @click="onAction(item, action.key)"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path v-for="d in action.paths" :key="d" :d="d" />
                </svg>
                {{ action.label }}
              </button>
            </div>

            <!-- 定时间 -->
            <form
              v-if="isPanelOpen(item.id, 'schedule')"
              class="inbox-panel"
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

            <!-- 委派 -->
            <form
              v-if="isPanelOpen(item.id, 'delegate')"
              class="inbox-panel"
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
          </template>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useItemStore } from '@/stores/useItemStore'
import EmptyState from '@/components/ui/EmptyState.vue'
import DateTimePicker from '@/components/ui/DateTimePicker.vue'
import HardTimeCheck from '@/components/ui/HardTimeCheck.vue'
import { defaultScheduleTimestamp } from '@/utils/scheduleGroups'
import { notifyError, notifyToast } from '@/utils/notify'
import { usePending } from '@/composables/usePending'
import { notifyUndoable } from '@/utils/undoToast'
import type { ItemUndo } from '@/stores/useItemStore'
import type { Item } from '@/types'

type PanelMode = 'schedule' | 'delegate'
type ActionKey = PanelMode | 'project' | 'someday' | 'drop'

/** 操作栏：图标是 24 网格上的线稿，与全站线性图标一致 */
const ACTIONS: { key: ActionKey; label: string; paths: string[] }[] = [
  {
    key: 'schedule',
    label: '定时间',
    paths: [
      'M4 7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3Z',
      'M8 2.5V6M16 2.5V6M4 10h16'
    ]
  },
  {
    key: 'delegate',
    label: '委派',
    paths: [
      'M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
      'M3 20.5c.6-3.4 3.2-5.5 6.5-5.5 1.3 0 2.5.3 3.5.9',
      'M15.5 17.5h6M18.5 14.5l3 3-3 3'
    ]
  },
  {
    key: 'project',
    label: '变成项目',
    paths: ['M12 3.5 3.5 8 12 12.5 20.5 8Z', 'M3.5 12.5 12 17l8.5-4.5', 'M3.5 16.5 12 21l8.5-4.5']
  },
  {
    key: 'someday',
    label: '以后再说',
    paths: ['M20 14.2A8 8 0 0 1 9.8 4a7.5 7.5 0 1 0 10.2 10.2Z']
  },
  {
    key: 'drop',
    label: '删除',
    paths: [
      'M4.5 7h15M9.5 7V4.5h5V7',
      'm6.5 7 .9 11.6a2 2 0 0 0 2 1.9h5.2a2 2 0 0 0 2-1.9L17.5 7',
      'M10.5 11v5.5M13.5 11v5.5'
    ]
  }
]

const router = useRouter()
const store = useItemStore()

const activePanel = ref<{ itemId: string; mode: PanelMode } | null>(null)
const expandedId = ref<string | null>(null)

/** 当前处理的那条：点过的优先；它处理完离开收件箱后，自动轮到第一条 */
const currentId = computed(() => {
  const items = store.inboxItems
  if (expandedId.value && items.some((item) => item.id === expandedId.value)) {
    return expandedId.value
  }
  return items[0]?.id ?? null
})

function focusItem(id: string) {
  if (id === currentId.value) return
  // 切到别的条目时收起上一条的面板；正在保存的面板留着，存完自己会收
  const open = activePanel.value
  if (open && !isPending(open.itemId)) activePanel.value = null
  expandedId.value = id
  error.value = ''
}

function isPanelAction(key: ActionKey): key is PanelMode {
  return key === 'schedule' || key === 'delegate'
}

function isActionActive(itemId: string, key: ActionKey): boolean {
  return isPanelAction(key) && isPanelOpen(itemId, key)
}

function onAction(item: Item, key: ActionKey) {
  if (isPanelAction(key)) openPanel(item.id, key)
  else if (key === 'project') toProject(item)
  else if (key === 'someday') void toSomeday(item)
  else void removeItem(item)
}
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
  let undo: ItemUndo | undefined
  const ok = await act(
    item.id,
    'someday',
    async () => {
      undo = await store.moveToSomeday(item.id)
    },
    '移到以后再说失败，请重试'
  )
  if (!ok || !undo) return
  closePanelOf(item.id)
  notifyUndoable(`「${item.content}」移到以后再说了`, undo)
}

async function removeItem(item: Item) {
  let undo: ItemUndo | undefined
  const ok = await act(
    item.id,
    'drop',
    async () => {
      undo = await store.dropItem(item.id)
    },
    '删除事项失败，请重试'
  )
  if (!ok || !undo) return
  closePanelOf(item.id)
  notifyUndoable(`已删除「${item.content}」`, undo)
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
.inbox-row {
  @apply -mx-3 px-3 py-3.5;
}

/* 相邻两条都折叠时用细线隔开；当前那条是卡片，自带边界 */
.inbox-row:not(.is-current) + .inbox-row:not(.is-current) {
  @apply border-t border-calm-200;
}

.inbox-row.is-current {
  @apply my-1 rounded-2xl bg-white shadow-lift;
}

.action-tile {
  @apply flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl text-[12px]
         text-calm-700 transition-colors duration-150 active:bg-calm-100 disabled:opacity-45;
}

.action-tile.is-active {
  @apply bg-primary-50 text-primary-800;
}

.action-tile.is-danger {
  @apply text-clay-600 active:bg-clay-50;
}

.inbox-panel {
  @apply mt-3 space-y-2.5 rounded-xl bg-calm-50 p-3;
}
</style>
