<template>
  <div>
    <!-- 任务管理 -->
    <div class="mb-8">
      <div class="flex items-center justify-between mb-4">
        <h2 class="text-[22px] font-semibold tracking-tight text-calm-900">任务管理</h2>
        <button @click="goToTaskCreate" class="btn-primary py-2 px-4 text-sm">添加任务</button>
      </div>

      <div
        v-if="store.tasks.length === 0"
        class="rounded-xl border border-dashed border-calm-300 px-5 py-8 text-center"
      >
        <p class="text-[14px] text-calm-600">还没有创建任务</p>
      </div>

      <!-- "克"任务 -->
      <div v-if="dontWantTasks.length > 0" class="mb-6">
        <h3 class="mb-3 text-[13px] font-medium uppercase tracking-[0.12em] text-calm-400">「克」任务</h3>
        <div class="space-y-3">
          <div
            v-for="task in dontWantTasks"
            :key="task.id"
            class="card"
            :class="{
              'settings-milestone-card': isTaskEnded(task) && taskOutcomeMilestone(task),
              'settings-comfort-card': isTaskEnded(task) && taskOutcomeComfort(task)
            }"
          >
            <div class="flex items-center justify-between mb-2">
              <div class="flex min-w-0 items-center">
                <button
                  @click="handleToggleTask(task)"
                  :disabled="isTaskEnded(task)"
                  :title="isTaskEnded(task) ? '已结束的任务不可重新启用' : undefined"
                  class="mr-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2"
                  :class="{
                    'border-primary-500 bg-primary-500': task.isEnabled && !isTaskEnded(task),
                    'border-calm-300 bg-calm-50': !task.isEnabled && !isTaskEnded(task),
                    'border-calm-300 bg-calm-100 cursor-not-allowed': isTaskEnded(task)
                  }"
                >
                  <span
                    v-if="task.isEnabled"
                    :class="isTaskEnded(task) ? 'text-calm-400' : 'text-white'"
                  >
                    ✓
                  </span>
                </button>
                <span
                  class="min-w-0 truncate"
                  :class="{ 'text-calm-400 line-through': !task.isEnabled }"
                >
                  {{ task.name }}
                </span>
                <span
                  class="ml-2 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                  :class="taskPhaseClass(task)"
                >
                  {{ taskPhaseLabel(task) }}
                </span>

              </div>

              <button
                @click="showTaskDeleteConfirm(task.id, task.name)"
                class="text-calm-400 hover:text-clay-500 transition-colors"
              >
                ✕
              </button>
            </div>

            <!-- 结束结果 -->
            <div
              v-if="isTaskEnded(task)"
              class="settings-result relative mb-3 overflow-hidden rounded-xl border px-3.5 py-3"
              :class="
                taskOutcomeMilestone(task)
                  ? 'border-primary-100 bg-primary-50/70'
                  : 'border-calm-200 bg-calm-50/70'
              "
            >
              <MilestoneGlow v-if="taskOutcomeMilestone(task)" align="left" :intensity="0.8" />
              <MilestoneGlow
                v-else-if="taskOutcomeComfort(task)"
                tone="comfort"
                align="left"
                :intensity="0.8"
              />
              <div class="relative z-10 flex items-center gap-3.5">
                <MilestoneBadge v-if="taskOutcomeMilestone(task)" size="lg" />
                <ComfortBadge v-else-if="taskOutcomeComfort(task)" size="lg" />
                <div class="min-w-0 flex-1">
                  <p
                    class="text-[11px] font-medium tracking-[0.16em]"
                    :class="taskOutcomeMilestone(task) ? 'text-primary-600' : 'text-calm-500'"
                  >
                    {{ taskOutcomeMilestone(task) ? '里程碑达成' : taskOutcomeKicker(task) }}
                  </p>
                  <p
                    class="mt-0.5 text-[20px] font-semibold leading-tight tracking-tight"
                    :class="taskOutcomeMilestone(task) ? 'text-primary-800' : 'text-calm-700'"
                  >
                    {{ taskOutcomeLabel(task) }}
                  </p>
                  <p
                    v-if="taskOutcomeComfort(task)"
                    class="mt-1 text-[12px] leading-relaxed text-calm-500"
                  >
                    {{ taskOutcomeComfortText(task) }}
                  </p>
                </div>
                <span
                  v-if="taskOutcomeMilestone(task)"
                  class="ml-auto shrink-0 self-start rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-medium text-primary-700"
                >
                  共 {{ store.getTaskPlanDays(task) }} 天
                </span>
              </div>
            </div>

            <!-- 统计信息 -->
            <div v-if="store.getTaskStats(task.id)" class="pl-11">
              <div class="text-xs text-calm-500 space-y-1">
                <div class="flex justify-between">
                  <span>任务周期：</span>
                  <span class="font-medium">{{ formatTaskPeriod(task) }}</span>
                </div>
                <div class="flex justify-between">
                  <span>关联次数：</span>
                  <span class="font-medium">{{
                    store.getTaskStats(task.id)?.associationCount || 0
                  }}</span>
                </div>
                <div class="flex justify-between">
                  <span>成功率：</span>
                  <span class="font-medium"
                    >{{ store.getTaskStats(task.id)?.successRate || 0 }}%</span
                  >
                </div>
                <div
                  v-if="store.getTaskStats(task.id)?.lastAssociatedAt"
                  class="flex justify-between"
                >
                  <span>最近关联：</span>
                  <span class="font-medium">
                    {{ formatDate(store.getTaskStats(task.id)!.lastAssociatedAt!) }}
                  </span>
                </div>
                <div v-else class="text-calm-400 italic">尚未关联过冲动记录</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- "修"任务 -->
      <div v-if="doWantTasks.length > 0" class="mb-6">
        <h3 class="mb-3 text-[13px] font-medium uppercase tracking-[0.12em] text-calm-400">「修」任务</h3>
        <div class="space-y-3">
          <div
            v-for="task in doWantTasks"
            :key="task.id"
            class="card"
            :class="{
              'settings-milestone-card': isTaskEnded(task) && taskOutcomeMilestone(task),
              'settings-comfort-card': isTaskEnded(task) && taskOutcomeComfort(task)
            }"
          >
            <div class="flex items-center justify-between mb-2">
              <div class="flex min-w-0 items-center">
                <button
                  @click="handleToggleTask(task)"
                  :disabled="isTaskEnded(task)"
                  :title="isTaskEnded(task) ? '已结束的任务不可重新启用' : undefined"
                  class="mr-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2"
                  :class="{
                    'border-primary-600 bg-primary-600': task.isEnabled && !isTaskEnded(task),
                    'border-calm-300 bg-calm-50': !task.isEnabled && !isTaskEnded(task),
                    'border-calm-300 bg-calm-100 cursor-not-allowed': isTaskEnded(task)
                  }"
                >
                  <span
                    v-if="task.isEnabled"
                    :class="isTaskEnded(task) ? 'text-calm-400' : 'text-white'"
                  >
                    ✓
                  </span>
                </button>
                <span
                  class="min-w-0 truncate"
                  :class="{ 'text-calm-400 line-through': !task.isEnabled }"
                >
                  {{ task.name }}
                </span>
                <span
                  class="ml-2 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                  :class="taskPhaseClass(task)"
                >
                  {{ taskPhaseLabel(task) }}
                </span>

              </div>

              <button
                @click="showTaskDeleteConfirm(task.id, task.name)"
                class="text-calm-400 hover:text-clay-500 transition-colors"
              >
                ✕
              </button>
            </div>

            <!-- 结束结果 -->
            <div
              v-if="isTaskEnded(task)"
              class="settings-result relative mb-3 overflow-hidden rounded-xl border px-3.5 py-3"
              :class="
                taskOutcomeMilestone(task)
                  ? 'border-primary-100 bg-primary-50/70'
                  : 'border-calm-200 bg-calm-50/70'
              "
            >
              <MilestoneGlow v-if="taskOutcomeMilestone(task)" align="left" :intensity="0.8" />
              <MilestoneGlow
                v-else-if="taskOutcomeComfort(task)"
                tone="comfort"
                align="left"
                :intensity="0.8"
              />
              <div class="relative z-10 flex items-center gap-3.5">
                <MilestoneBadge v-if="taskOutcomeMilestone(task)" size="lg" />
                <ComfortBadge v-else-if="taskOutcomeComfort(task)" size="lg" />
                <div class="min-w-0 flex-1">
                  <p
                    class="text-[11px] font-medium tracking-[0.16em]"
                    :class="taskOutcomeMilestone(task) ? 'text-primary-600' : 'text-calm-500'"
                  >
                    {{ taskOutcomeMilestone(task) ? '里程碑达成' : taskOutcomeKicker(task) }}
                  </p>
                  <p
                    class="mt-0.5 text-[20px] font-semibold leading-tight tracking-tight"
                    :class="taskOutcomeMilestone(task) ? 'text-primary-800' : 'text-calm-700'"
                  >
                    {{ taskOutcomeLabel(task) }}
                  </p>
                  <p
                    v-if="taskOutcomeComfort(task)"
                    class="mt-1 text-[12px] leading-relaxed text-calm-500"
                  >
                    {{ taskOutcomeComfortText(task) }}
                  </p>
                </div>
                <span
                  v-if="taskOutcomeMilestone(task)"
                  class="ml-auto shrink-0 self-start rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-medium text-primary-700"
                >
                  共 {{ store.getTaskPlanDays(task) }} 天
                </span>
              </div>
            </div>

            <!-- 任务周期信息 -->
            <div class="pl-11">
              <div class="text-xs text-calm-500 space-y-1">
                <div class="flex justify-between">
                  <span>任务周期：</span>
                  <span class="font-medium">{{ formatTaskPeriod(task) }}</span>
                </div>
                <div v-if="!isTaskEnded(task)" class="flex justify-between">
                  <span>今日打卡:</span>
                  <span class="font-medium">
                    {{ store.hasCheckedInToday(task.id) ? '已完成' : '待完成' }}
                  </span>
                </div>
                <div v-else class="flex justify-between">
                  <span>完成天数:</span>
                  <span class="font-medium">
                    {{ store.getTaskCompletedDays(task) }}/{{ store.getTaskTargetDays(task) }} 天
                  </span>
                </div>
                <div v-if="store.getTaskCheckIns(task.id).length > 0" class="flex justify-between">
                  <span>累计打卡:</span>
                  <span class="font-medium">{{ store.getTaskCheckIns(task.id).length }} 次</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 倾诉选项管理 -->
    <div class="card mb-6">
      <div class="flex items-center justify-between mb-3">
        <h3 class="font-medium text-calm-800">倾诉选项管理</h3>
        <button @click="showDumpManager = true" class="btn-primary py-1.5 px-3 text-sm">
          管理选项
        </button>
      </div>
      <p class="text-[13px] text-calm-500">共 {{ store.dumpOptions.length }} 个选项</p>
    </div>

    <!-- 云同步（隐藏中，开关见 src/config/features.ts） -->
    <div v-if="CLOUD_ENABLED" class="card mb-6">
      <h3 class="font-medium text-calm-800 mb-3 flex items-center">
        <span class="mr-2">☁️</span>
        云同步
      </h3>

      <template v-if="!cloudStore.isSignedIn">
        <p class="text-sm text-calm-500 mb-4">
          登录后可以把任务、打卡记录和念备份到云端，换手机或换浏览器时一键恢复。
        </p>
        <button @click="showCloudLogin = true" class="btn-primary w-full">登录云同步</button>
        <p class="text-xs text-calm-400 mt-3">
          使用 WorkBuddy 账号登录，无需注册，登录后即可上传或恢复云端数据。
        </p>
      </template>

      <template v-else>
        <div class="mb-4 space-y-1">
          <p class="text-sm text-calm-700">
            已登录：<span class="font-medium">{{ cloudStore.displayName }}</span>
          </p>
          <p v-if="cloudStore.latestBackup" class="text-xs text-calm-400">
            云端最近备份：{{ formatCloudTime(cloudStore.latestBackup.createdAt) }} ·
            {{ cloudStore.latestBackup.taskCount }} 个任务 /
            {{ cloudStore.latestBackup.nianCount }} 条念
          </p>
          <p v-else-if="cloudStore.summaryLoaded" class="text-xs text-calm-400">
            云端还没有备份，建议先上传当前数据
          </p>
          <p v-else class="text-xs text-calm-400">正在读取云端数据...</p>
        </div>

        <div class="space-y-3">
          <button
            @click="handleCloudUpload"
            :disabled="cloudStore.uploading"
            class="btn-primary w-full"
          >
            {{ cloudStore.uploading ? '上传中...' : '☁️ 上传到云端' }}
          </button>

          <button
            v-if="cloudStore.latestBackup"
            @click="handleCloudRestore"
            :disabled="cloudStore.restoring"
            class="btn-secondary w-full"
          >
            {{ cloudStore.restoring ? '读取中...' : '📥 从云端恢复' }}
          </button>

          <button @click="handleCloudSignOut" class="btn-secondary w-full text-sm">退出登录</button>
        </div>

        <p class="text-xs text-calm-400 mt-3">
          每次上传都会生成一条云端快照，恢复时使用最新的一条。本地数据不会被自动覆盖。
        </p>
      </template>
    </div>

    <!-- 本地备份 -->
    <div class="card mb-6">
      <h3 class="mb-3 font-medium text-calm-800">本地备份</h3>
      <p class="mb-4 text-[13px] leading-relaxed text-calm-500">
        数据只存在这台设备。导出文件用于备份，或换设备时导入。
      </p>

      <div class="space-y-3">
        <button @click="handleExport" class="btn-primary w-full">导出备份文件</button>
        <button @click="pickBackupFile" class="btn-secondary w-full">从备份文件恢复</button>
        <input
          ref="fileInput"
          type="file"
          accept="application/json,.json"
          class="hidden"
          @change="handleFileChange"
        />
      </div>

    </div>

    <!-- 数据管理 -->
    <div class="card mb-6">
      <h3 class="font-medium text-calm-800 mb-3">数据管理</h3>
      <div class="space-y-3">
        <div class="flex justify-between items-center">
          <span class="text-calm-500">本机数据</span>
          <span class="text-calm-800 font-medium">
            {{ store.tasks.length }} 个任务, {{ store.nians.length }} 条念,
            {{ store.urgeLogs.length }} 条记录
          </span>
        </div>

        <div class="flex space-x-3">
          <button
            @click="clearAllData"
            class="btn-secondary flex-1 text-clay-600 border-clay-200 hover:bg-clay-50"
          >
            清除所有数据
          </button>
        </div>
      </div>
    </div>

    <!-- 应用信息 -->
    <div class="card">
      <h3 class="mb-3 font-medium text-calm-800">关于</h3>
      <div class="space-y-1 text-[13px] text-calm-500">
        <p>版本 {{ appVersion }}</p>
        <p v-if="CLOUD_ENABLED">数据存在本机，登录后可同步到云端。</p>
        <p v-else>数据只存在本机浏览器。</p>
        <p class="pt-2 text-[12px] text-calm-400">一念 · 冲动管理</p>
      </div>

      <div class="mt-4 flex flex-wrap items-center gap-3 border-t border-calm-200 pt-4">
        <button
          @click="checkForUpdate"
          :disabled="updateBusy"
          class="btn-secondary min-h-[40px] px-4 py-2 text-[13px]"
        >
          {{ updateLabel }}
        </button>
        <span v-if="updateHint" class="text-[12px] text-calm-400">{{ updateHint }}</span>
      </div>
    </div>

    <!-- 确认清除弹窗 -->
    <div
      v-if="showConfirmClear"
      class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50"
      @click.self="showConfirmClear = false"
    >
      <div class="bg-white rounded-2xl p-6 w-full max-w-md">
        
        <h3 class="text-lg font-medium text-calm-800 mb-2 text-center">确认清除数据</h3>
        <p class="mb-6 text-center text-[13px] text-calm-500">删除后无法恢复。</p>

        <div class="flex space-x-3">
          <button @click="showConfirmClear = false" class="btn-secondary flex-1">取消</button>
          <button @click="confirmClearData" class="btn-primary flex-1 bg-clay-500 hover:bg-clay-600">
            确认清除
          </button>
        </div>
      </div>
    </div>
    <!-- 恢复确认弹窗 -->
    <div
      v-if="pendingBackup"
      class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50"
      @click.self="cancelRestore"
    >
      <div class="bg-white rounded-2xl p-6 w-full max-w-md">
        
        <h3 class="text-lg font-medium text-calm-800 mb-2 text-center">确认恢复备份</h3>
        <p class="text-calm-600 text-center mb-4">
          备份包含 {{ pendingBackup.tasks.length }} 个任务、{{
            pendingBackup.urgeLogs.length
          }}
          条冲动记录、{{ pendingBackup.nians?.length || 0 }}
          条念。
        </p>
        <p class="mb-6 text-center text-[13px] text-calm-500">会覆盖本地现有数据，无法撤销。</p>

        <div class="flex space-x-3">
          <button @click="cancelRestore" class="btn-secondary flex-1">取消</button>
          <button @click="confirmRestore" class="btn-primary flex-1">确认恢复</button>
        </div>
      </div>
    </div>

    <!-- 任务删除确认弹窗 -->
    <div
      v-if="showTaskDeleteConfirmModal"
      class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50"
      @click.self="cancelTaskDelete"
    >
      <div class="bg-white rounded-2xl p-6 w-full max-w-md">
        
        <h3 class="text-lg font-medium text-calm-800 mb-2 text-center">确认删除任务</h3>
        <p class="text-calm-600 text-center mb-4">「{{ taskToDelete?.name }}」</p>
        <p class="mb-6 text-center text-[13px] text-calm-500">会一并删除关联的冲动与打卡记录。</p>

        <div class="flex space-x-3">
          <button @click="cancelTaskDelete" class="btn-secondary flex-1">取消</button>
          <button @click="confirmTaskDelete" class="btn-primary flex-1 bg-clay-500 hover:bg-clay-600">
            确认删除
          </button>
        </div>
      </div>
    </div>

    <!-- 通知容器 -->
    <NotificationContainer :notifications="notifications" @remove="removeNotification" />

    <!-- 倾诉选项管理弹窗 -->
    <DumpOptionsManager :is-open="showDumpManager" @close="showDumpManager = false" />

    <!-- 云端同步登录弹窗（隐藏中） -->
    <CloudLoginModal v-if="CLOUD_ENABLED" :is-open="showCloudLogin" @close="showCloudLogin = false" />

    <!-- 云端数据恢复确认（隐藏中） -->
    <div
      v-if="CLOUD_ENABLED && pendingCloudBackup"
      class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50"
      @click.self="pendingCloudBackup = null"
    >
      <div class="bg-white rounded-2xl p-6 w-full max-w-md">
        
        <h3 class="text-lg font-medium text-calm-800 mb-2 text-center">确认从云端恢复</h3>
        <p class="text-calm-600 text-center mb-4">
          云端备份包含 {{ pendingCloudBackup.taskCount }} 个任务、{{
            pendingCloudBackup.urgeCount
          }}
          条冲动记录、{{ pendingCloudBackup.nianCount }} 条念。
        </p>
        <p class="text-calm-500 text-xs text-center mb-4">
          备份时间：{{ formatCloudTime(pendingCloudBackup.createdAt) }}
        </p>
        <p class="mb-6 text-center text-[13px] text-calm-500">会覆盖本地现有数据，无法撤销。</p>

        <div class="flex space-x-3">
          <button @click="pendingCloudBackup = null" class="btn-secondary flex-1">取消</button>
          <button @click="confirmCloudRestore" class="btn-primary flex-1">确认恢复</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { CLOUD_ENABLED } from '@/config/features'
import { useCloudStore } from '@/stores/useCloudStore'
import { useNotification } from '@/composables/useNotification'
import { useAppUpdate } from '@/composables/useAppUpdate'
import NotificationContainer from '@/components/NotificationContainer.vue'
import DumpOptionsManager from '@/components/DumpOptionsManager.vue'
import CloudLoginModal from '@/components/CloudLoginModal.vue'
import { buildBackupFile, downloadBackup, readBackupFile } from '@/utils/localBackup'
import type { Task, BackupFile } from '@/types'
import {
  getComfortKicker,
  getComfortLine,
  getTaskOutcomeLabel,
  getTaskPhaseLabel,
  isComfortOutcome,
  isMilestoneOutcome
} from '@/utils/taskStatus'
import MilestoneBadge from '@/components/MilestoneBadge.vue'
import ComfortBadge from '@/components/ComfortBadge.vue'
import MilestoneGlow from '@/components/MilestoneGlow.vue'
import type { CloudBackupRecord } from '@/utils/cloudBackup'

const router = useRouter()
const store = useUrgeStore()
const cloudStore = useCloudStore()
const { notifications, showSuccess, showError, removeNotification } = useNotification()
const { label: updateLabel, hint: updateHint, busy: updateBusy, checkForUpdate } = useAppUpdate()
const appVersion = __APP_VERSION__

const showConfirmClear = ref(false)
const showDumpManager = ref(false)
const showCloudLogin = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const pendingBackup = ref<BackupFile | null>(null)
const pendingCloudBackup = ref<CloudBackupRecord | null>(null)

onMounted(() => {
  if (CLOUD_ENABLED) void cloudStore.refreshCloudSummary()
})

// 任务删除相关状态
const showTaskDeleteConfirmModal = ref(false)
const taskToDelete = ref<{ id: string; name: string } | null>(null)

// 计算属性：筛选不同类型的任务
const dontWantTasks = computed(() => {
  return store.tasks.filter((task) => task.type === 'DONT_WANT')
})

const doWantTasks = computed(() => {
  return store.tasks.filter((task) => task.type === 'DO_WANT')
})

const goToTaskCreate = () => {
  router.push('/task/create')
}

const clearAllData = () => {
  showConfirmClear.value = true
}

const confirmClearData = () => {
  store.tasks = []
  store.urgeLogs = []
  store.checkInRecords = []
  store.nians = []
  showConfirmClear.value = false
}

// 任务删除相关方法
const showTaskDeleteConfirm = (taskId: string, taskName: string) => {
  taskToDelete.value = { id: taskId, name: taskName }
  showTaskDeleteConfirmModal.value = true
}

const confirmTaskDelete = () => {
  if (taskToDelete.value) {
    store.deleteTask(taskToDelete.value.id)
    showTaskDeleteConfirmModal.value = false
    taskToDelete.value = null
  }
}

const cancelTaskDelete = () => {
  showTaskDeleteConfirmModal.value = false
  taskToDelete.value = null
}

const isTaskEnded = (task: Task) => store.getTaskPhase(task) === 'ENDED'

const taskPhaseLabel = (task: Task) => getTaskPhaseLabel(store.getTaskPhase(task))

const taskPhaseClass = (task: Task) => {
  switch (store.getTaskPhase(task)) {
    case 'ACTIVE':
      return 'bg-primary-50 text-primary-700'
    case 'UPCOMING':
      return 'bg-calm-100 text-calm-500'
    default:
      return 'bg-calm-100 text-calm-500'
  }
}

const taskOutcomeLabel = (task: Task) => getTaskOutcomeLabel(store.getTaskOutcome(task))

const taskOutcomeMilestone = (task: Task) => isMilestoneOutcome(store.getTaskOutcome(task))

const taskOutcomeComfort = (task: Task) => isComfortOutcome(store.getTaskOutcome(task))

const taskOutcomeKicker = (task: Task) => getComfortKicker(store.getTaskOutcome(task))

const taskOutcomeComfortText = (task: Task) => getComfortLine(store.getTaskOutcome(task))

const handleToggleTask = (task: Task) => {
  if (isTaskEnded(task)) return
  store.toggleTask(task.id)
}

const formatTaskPeriod = (task: Task) => {
  const startDate = new Date(task.startDate)
  const endDate = new Date(task.endDate)
  const totalDays = store.getTaskPlanDays(task)

  // 根据任务类型显示不同的前缀
  if (task.type === 'DONT_WANT') {
    return `${startDate.getMonth() + 1}/${startDate.getDate()} - ${endDate.getMonth() + 1}/${endDate.getDate()} (${totalDays}天)`
  } else {
    return `${startDate.getMonth() + 1}/${startDate.getDate()} - ${endDate.getMonth() + 1}/${endDate.getDate()} (${totalDays}天)`
  }
}

const formatDate = (timestamp: number) => {
  const date = new Date(timestamp)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)

  const dateTime = new Date(date.getFullYear(), date.getMonth(), date.getDate())

  if (dateTime.getTime() === today.getTime()) {
    return '今天'
  } else if (dateTime.getTime() === yesterday.getTime()) {
    return '昨天'
  } else {
    return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
  }
}

// 本地备份：导出为 JSON 文件
const handleExport = () => {
  try {
    const backup = buildBackupFile({
      tasks: store.tasks,
      urgeLogs: store.urgeLogs,
      checkInRecords: store.checkInRecords,
      dumpOptions: store.dumpOptions,
      nians: store.nians
    })
    downloadBackup(backup)
    showSuccess('备份文件已导出')
  } catch (err) {
    console.error('导出备份失败:', err)
    showError('导出备份失败')
  }
}

const pickBackupFile = () => {
  fileInput.value?.click()
}

const handleFileChange = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  // 清空 value，保证同一文件可以重复选择
  input.value = ''
  if (!file) return

  try {
    pendingBackup.value = await readBackupFile(file)
  } catch (err) {
    console.error('读取备份文件失败:', err)
    showError((err as Error).message || '读取备份文件失败')
  }
}

const cancelRestore = () => {
  pendingBackup.value = null
}

const confirmRestore = () => {
  if (!pendingBackup.value) return

  const { tasks, urgeLogs, checkInRecords, dumpOptions, nians } = pendingBackup.value

  store.tasks = tasks
  store.urgeLogs = urgeLogs
  store.checkInRecords = checkInRecords
  if (dumpOptions && dumpOptions.length > 0) {
    store.dumpOptions = dumpOptions
  }
  if (nians) {
    store.nians = nians
  }

  pendingBackup.value = null
  showSuccess('数据已从备份恢复')
}

// ============ 云同步 ============

const formatCloudTime = (iso: string) => {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '刚刚'
  const pad = (n: number) => n.toString().padStart(2, '0')
  return `${date.getMonth() + 1}/${date.getDate()} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const handleCloudUpload = async () => {
  try {
    await cloudStore.uploadCurrentData()
    showSuccess('已上传到云端')
  } catch (err) {
    console.error('[云同步] 上传失败:', (err as Error).message)
    showError((err as Error).message || '上传到云端失败')
  }
}

const handleCloudRestore = async () => {
  cloudStore.restoring = true
  try {
    const record = await cloudStore.loadLatestFromCloud()
    if (!record) {
      showError('云端暂无备份数据')
      return
    }
    pendingCloudBackup.value = record
  } catch (err) {
    console.error('[云同步] 读取云端数据失败:', (err as Error).message)
    showError((err as Error).message || '读取云端数据失败')
  } finally {
    cloudStore.restoring = false
  }
}

const confirmCloudRestore = () => {
  if (!pendingCloudBackup.value) return
  cloudStore.applyCloudBackup(pendingCloudBackup.value.data)
  pendingCloudBackup.value = null
  showSuccess('数据已从云端恢复')
}

const handleCloudSignOut = async () => {
  try {
    await cloudStore.signOut()
    showSuccess('已退出登录')
  } catch (err) {
    console.error('[云同步] 退出登录失败:', (err as Error).message)
    showError('退出登录失败，请重试')
  }
}
</script>

<style scoped>
.settings-milestone-card {
  border-color: #b9e1d0;
  background: linear-gradient(180deg, #ffffff 0%, #f4fbf8 100%);
}

.settings-comfort-card {
  border-color: #e3e6e4;
  background: linear-gradient(180deg, #ffffff 0%, #f7f9f8 100%);
}

.settings-result {
  animation: settings-result-in 0.6s cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes settings-result-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .settings-result {
    animation: none;
  }
}
</style>
