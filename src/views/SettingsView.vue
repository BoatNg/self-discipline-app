<template>
  <div class="space-y-8">
    <section>
      <div class="flex items-center justify-between">
        <h2 class="text-[17px] font-semibold text-calm-900">任务</h2>
        <button type="button" class="btn-text" @click="goToTaskCreate">新建</button>
      </div>

      <EmptyState
        v-if="store.tasks.length === 0"
        art="seed"
        title="还没有任务"
        hint="写下想养成或戒掉的习惯"
      />

      <template v-else>
        <section v-for="group in taskGroups" :key="group.phase" class="mt-1">
          <h3 class="text-[14px] font-medium text-calm-500">{{ group.label }}</h3>
          <ul class="divide-y divide-calm-200">
            <li
              v-for="task in group.tasks"
              :key="task.id"
              class="flex min-h-[68px] items-center gap-3 py-2"
            >
              <template v-if="isTaskEnded(task)">
                <MilestoneBadge v-if="taskOutcomeMilestone(task)" />
                <ComfortBadge v-else />
              </template>
              <div class="min-w-0 flex-1">
                <p
                  class="truncate text-[16px]"
                  :class="task.isEnabled ? 'text-calm-900' : 'text-calm-500'"
                >
                  {{ task.name }}
                </p>
                <p class="truncate text-[13px] tabular-nums text-calm-500">{{ taskNote(task) }}</p>
              </div>
              <button
                v-if="!isTaskEnded(task)"
                type="button"
                role="switch"
                class="switch"
                :aria-checked="task.isEnabled"
                :aria-label="`启用：${task.name}`"
                :aria-busy="isPending(task.id)"
                :disabled="isPending(task.id)"
                @click="handleToggleTask(task)"
              ></button>
              <button
                type="button"
                class="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-calm-500 active:bg-calm-100"
                :aria-label="`删除：${task.name}`"
                @click="showTaskDeleteConfirm(task.id, task.name)"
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
                  <path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />
                </svg>
              </button>
            </li>
          </ul>
        </section>
      </template>
    </section>

    <section>
      <h2 class="text-[17px] font-semibold text-calm-900">账号</h2>
      <dl class="mt-1 divide-y divide-calm-200">
        <div class="setting-row">
          <dt>当前登录</dt>
          <dd class="truncate text-calm-500">{{ cloudStore.displayName }}</dd>
        </div>
        <div class="setting-row">
          <dt class="shrink-0">云端数据</dt>
          <dd class="py-3 text-right text-[14px] leading-relaxed text-calm-500">
            {{ dataSummary }}
          </dd>
        </div>
        <div class="setting-row">
          <dt>版本 {{ appVersion }}</dt>
          <dd class="flex items-center gap-3">
            <span v-if="updateHint" class="text-[13px] text-calm-500">{{ updateHint }}</span>
            <button type="button" class="btn-text" :disabled="updateBusy" @click="checkForUpdate">
              {{ updateLabel }}
            </button>
          </dd>
        </div>
      </dl>
    </section>

    <div class="space-y-1">
      <button
        type="button"
        :disabled="signingOut"
        :aria-busy="signingOut"
        class="btn-secondary min-h-[52px] w-full"
        @click="handleSignOut"
      >
        {{ signingOut ? '退出中...' : '退出登录' }}
      </button>
      <button
        type="button"
        :disabled="clearing"
        class="btn-text w-full justify-center !text-clay-600"
        @click="clearAllData"
      >
        清除所有数据
      </button>
    </div>

    <BaseSheet :open="showConfirmClear" label="清除所有数据？" @close="showConfirmClear = false">
      <p class="text-[16px] leading-relaxed text-calm-600">
        会清空云端的任务、冲动记录、打卡记录，以及全部事项和项目，无法恢复。
      </p>
      <button
        type="button"
        :disabled="clearing"
        :aria-busy="clearing"
        class="btn-primary mt-5 min-h-[52px] w-full !bg-clay-500 active:!bg-clay-600"
        @click="confirmClearData"
      >
        {{ clearing ? '清除中...' : '确认清除' }}
      </button>
    </BaseSheet>

    <BaseSheet
      :open="showTaskDeleteConfirmModal"
      label="删除任务"
      :title="`删除「${lastTaskToDeleteName}」？`"
      @close="cancelTaskDelete"
    >
      <p class="text-[16px] leading-relaxed text-calm-600">会一并删除关联的冲动与打卡记录。</p>
      <button
        type="button"
        :disabled="deletingTask"
        :aria-busy="deletingTask"
        class="btn-primary mt-5 min-h-[52px] w-full !bg-clay-500 active:!bg-clay-600"
        @click="confirmTaskDelete"
      >
        {{ deletingTask ? '删除中...' : '确认删除' }}
      </button>
    </BaseSheet>

    <NotificationContainer :notifications="notifications" @remove="removeNotification" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { useItemStore } from '@/stores/useItemStore'
import { useCloudStore } from '@/stores/useCloudStore'
import { useNotification } from '@/composables/useNotification'
import { useAppUpdate } from '@/composables/useAppUpdate'
import { notifyError } from '@/utils/notify'
import { usePending } from '@/composables/usePending'
import NotificationContainer from '@/components/NotificationContainer.vue'
import type { Task } from '@/types'
import { getTaskOutcomeLabel, isMilestoneOutcome } from '@/utils/taskStatus'
import MilestoneBadge from '@/components/MilestoneBadge.vue'
import ComfortBadge from '@/components/ComfortBadge.vue'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import EmptyState from '@/components/ui/EmptyState.vue'

const router = useRouter()
const store = useUrgeStore()
const itemStore = useItemStore()
const cloudStore = useCloudStore()
const { notifications, showSuccess, removeNotification } = useNotification()
const { label: updateLabel, hint: updateHint, busy: updateBusy, checkForUpdate } = useAppUpdate()
const appVersion = __APP_VERSION__

const showConfirmClear = ref(false)
const clearing = ref(false)
const signingOut = ref(false)

// 任务删除相关状态
const showTaskDeleteConfirmModal = ref(false)
const taskToDelete = ref<{ id: string; name: string } | null>(null)
const deletingTask = ref(false)

const TASK_GROUPS = [
  { phase: 'ACTIVE', label: '进行中' },
  { phase: 'UPCOMING', label: '未开始' },
  { phase: 'ENDED', label: '已结束' }
] as const

// 进行中 → 未开始 → 已结束；组内启用的在前，新建的在前
const taskGroups = computed(() =>
  TASK_GROUPS.map((group) => ({
    ...group,
    tasks: store.tasks
      .filter((task) => store.getTaskPhase(task) === group.phase)
      .sort((a, b) => Number(b.isEnabled) - Number(a.isEnabled) || Number(b.id) - Number(a.id))
  })).filter((group) => group.tasks.length > 0)
)

const dataSummary = computed(() =>
  [
    `${store.tasks.length} 个任务`,
    `${store.urgeLogs.length} 条冲动记录`,
    `${store.checkInRecords.length} 条打卡`,
    `${itemStore.projects.length} 个项目`,
    `${itemStore.items.length} 条事项`
  ].join('，')
)

const goToTaskCreate = () => {
  router.push('/task/create')
}

// ============ 数据管理 ============

const clearAllData = () => {
  showConfirmClear.value = true
}

const confirmClearData = async () => {
  if (clearing.value) return
  clearing.value = true
  try {
    await store.clearAllData()
    // 事项域与习惯域一起清空，并重新加载为干净状态
    await itemStore.loadFromCloud()
    showConfirmClear.value = false
    showSuccess('云端数据已清除')
  } catch (err) {
    notifyError(err, '清除数据失败，请稍后重试')
  } finally {
    clearing.value = false
  }
}

// ============ 账号 ============

const handleSignOut = async () => {
  if (signingOut.value) return
  signingOut.value = true
  try {
    await cloudStore.signOut()
    showSuccess('已退出登录')
    await router.replace('/login')
  } catch (err) {
    notifyError(err, '退出登录失败，请重试')
  } finally {
    signingOut.value = false
  }
}

// ============ 任务删除 ============

const showTaskDeleteConfirm = (taskId: string, taskName: string) => {
  taskToDelete.value = { id: taskId, name: taskName }
  showTaskDeleteConfirmModal.value = true
}

const confirmTaskDelete = async () => {
  if (!taskToDelete.value || deletingTask.value) return
  deletingTask.value = true
  try {
    await store.deleteTask(taskToDelete.value.id)
    showTaskDeleteConfirmModal.value = false
    taskToDelete.value = null
    showSuccess('任务已删除')
  } catch (err) {
    notifyError(err, '删除任务失败，请稍后重试')
  } finally {
    deletingTask.value = false
  }
}

const lastTaskToDeleteName = ref('')
watch(
  taskToDelete,
  (task) => {
    if (task) lastTaskToDeleteName.value = task.name
  },
  { immediate: true }
)

const cancelTaskDelete = () => {
  showTaskDeleteConfirmModal.value = false
  taskToDelete.value = null
}

const isTaskEnded = (task: Task) => store.getTaskPhase(task) === 'ENDED'

const taskOutcomeMilestone = (task: Task) => isMilestoneOutcome(store.getTaskOutcome(task))

const formatDay = (timestamp: number) => {
  const date = new Date(timestamp)
  return `${date.getMonth() + 1}/${date.getDate()}`
}

// 任务名下方的一行：结果或周期，加上累计
const taskNote = (task: Task) => {
  const head = isTaskEnded(task)
    ? getTaskOutcomeLabel(store.getTaskOutcome(task)) || '已结束'
    : `${formatDay(task.startDate)} 到 ${formatDay(task.endDate)}`
  if (task.type === 'DO_WANT') {
    return `${head}，打卡 ${store.getTaskCompletedDays(task)} / ${store.getTaskTargetDays(task)} 天`
  }
  const stats = store.getTaskStats(task.id)
  return `${head}，抗住 ${stats?.resistedCount || 0} / ${stats?.associationCount || 0} 次`
}

const { isPending, run } = usePending()

const handleToggleTask = async (task: Task) => {
  if (isTaskEnded(task)) return
  // 开关在保存期间不接受第二次点击，免得两次请求先后落库把状态弄反
  await run(task.id, async () => {
    try {
      await store.toggleTask(task.id)
    } catch (err) {
      notifyError(err, '更新任务状态失败，请稍后重试')
    }
  })
}
</script>

<style scoped>
.setting-row {
  @apply flex min-h-[56px] items-center justify-between gap-4 text-[16px] text-calm-900;
}
</style>
