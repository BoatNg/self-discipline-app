<template>
  <div class="pt-2">
    <p v-if="!project" class="py-16 text-center text-[14px] text-calm-500">项目不存在或已删除</p>

    <template v-else>
      <h2 class="break-words text-[26px] font-semibold leading-snug text-calm-900">
        {{ project.title }}
      </h2>
      <p class="mt-1.5 text-[16px] leading-relaxed text-calm-600">{{ project.outcome }}</p>
      <p
        v-if="project.archived && project.completedAt"
        class="mt-1.5 text-[14px] tabular-nums"
        :class="isDropped ? 'text-calm-500' : 'text-primary-700'"
      >
        {{ isDropped ? '放弃于' : '完成于' }} {{ formatFullDateTime(project.completedAt) }}
      </p>

      <section v-if="!project.archived" class="mt-7">
        <h3
          class="flex items-center gap-1.5 text-[14px] font-medium"
          :class="isStalled ? 'text-clay-600' : 'text-calm-500'"
        >
          <span>{{
            isStalled ? (stalledDays > 0 ? `已停滞 ${stalledDays} 天` : '刚刚停滞') : '下一步'
          }}</span>
          <span
            v-if="!isStalled && openItems.length > 0"
            class="tabular-nums text-calm-400"
            aria-hidden="true"
          >
            {{ openItems.length }}
          </span>
        </h3>

        <div v-if="openItems.length > 0" class="divide-y divide-calm-100">
          <div
            v-for="item in openItems"
            :key="item.id"
            class="flex min-h-[60px] items-center gap-3 py-2"
          >
            <button
              type="button"
              class="tick"
              :aria-label="`完成：${item.content}`"
              :disabled="completingId !== null"
              :aria-busy="completingId === item.id"
              @click="completeNext(item)"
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
              <p class="break-words text-[16px] leading-snug text-calm-900">
                {{ item.content }}
              </p>
              <p class="mt-0.5 text-[13px] tabular-nums text-calm-500">
                {{ nextTimeText(item) }}
              </p>
            </div>
          </div>
        </div>

        <form v-if="nextFormOpen" class="mt-3 space-y-3" @submit.prevent="saveNextAction">
          <input
            id="detail-next-content"
            v-model="nextContent"
            type="text"
            autocomplete="off"
            aria-label="下一个具体动作"
            placeholder="例如：先问清楚需要哪些材料"
            class="field-input"
            :disabled="savingNext"
          />
          <DateTimePicker
            id="detail-next-time"
            v-model="nextTime"
            aria-label="下一个动作的时间"
            :disabled="savingNext"
          />
          <p v-if="nextError" class="text-[14px] text-clay-600" role="alert">{{ nextError }}</p>
          <div class="flex gap-2">
            <button
              type="submit"
              class="btn-primary min-h-[52px] flex-1"
              :disabled="savingNext"
              :aria-busy="savingNext"
            >
              {{ savingNext ? '保存中...' : '保存下一步' }}
            </button>
            <button
              type="button"
              class="btn-secondary px-4"
              :disabled="savingNext"
              @click="closeNextForm"
            >
              取消
            </button>
          </div>
        </form>
        <template v-else>
          <button
            v-if="isStalled"
            type="button"
            class="btn-primary mt-3 min-h-[52px] w-full"
            @click="openNextForm"
          >
            添加下一步
          </button>
          <button
            v-else-if="!hasPendingFollowUp"
            type="button"
            class="btn-secondary mt-3 min-h-[48px] w-full"
            @click="openNextForm"
          >
            添加下一步
          </button>
        </template>
      </section>

      <section v-if="doneItems.length > 0" class="mt-7">
        <h3 class="text-[14px] font-medium text-calm-500">已完成</h3>
        <ul class="divide-y divide-calm-200">
          <li
            v-for="item in doneItems"
            :key="item.id"
            class="flex min-h-[52px] items-center justify-between gap-3 py-2"
          >
            <span class="min-w-0 break-words text-[16px] text-calm-600">{{ item.content }}</span>
            <span v-if="item.completedAt" class="shrink-0 text-[14px] tabular-nums text-calm-500">{{
              formatMonthDay(item.completedAt)
            }}</span>
          </li>
        </ul>
      </section>

      <!-- 随时可以结束：完成了，或不做了；结束后可以重新打开 -->
      <button
        v-if="project.archived"
        type="button"
        class="btn-secondary mt-8 min-h-[48px] w-full"
        :disabled="reopening"
        :aria-busy="reopening"
        @click="reopen"
      >
        重新打开
      </button>
      <div v-else class="mt-10 flex justify-center border-t border-calm-200 pt-2">
        <button type="button" class="btn-text !text-calm-500" @click="openEndSheet">
          结束项目
        </button>
      </div>

      <BaseSheet
        v-if="endSheetOpen"
        label="结束项目"
        :title="`结束「${project.title}」`"
        @close="closeEndSheet"
      >
        <p class="text-[14px] leading-relaxed text-calm-500">
          当初定的完成标准：<span class="text-calm-800">{{ project.outcome }}</span>
        </p>

        <template v-if="openItems.length > 0">
          <p class="mt-5 text-[14px] font-medium text-calm-700">
            还有 {{ openItems.length }} 条下一步没做
          </p>
          <div
            class="mt-2 flex rounded-full bg-calm-100 p-1"
            role="radiogroup"
            aria-label="没做的下一步"
          >
            <button
              v-for="option in LEFTOVER_OPTIONS"
              :key="option.value"
              type="button"
              role="radio"
              :aria-checked="leftover === option.value"
              class="min-h-[40px] flex-1 rounded-full text-[14px] transition-all duration-200"
              :class="
                leftover === option.value
                  ? 'bg-white font-medium text-primary-800 shadow-press'
                  : 'text-calm-600'
              "
              :disabled="endingWith !== null"
              @click="leftover = option.value"
            >
              {{ option.label }}
            </button>
          </div>
        </template>

        <p v-if="endError" class="mt-4 text-[14px] text-clay-600" role="alert">{{ endError }}</p>

        <div class="mt-6 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            class="btn-secondary min-h-[52px]"
            :disabled="endingWith !== null"
            :aria-busy="endingWith === 'dropped'"
            @click="endWith('dropped')"
          >
            不做了
          </button>
          <button
            type="button"
            class="btn-primary min-h-[52px]"
            :disabled="endingWith !== null"
            :aria-busy="endingWith === 'done'"
            @click="endWith('done')"
          >
            完成了
          </button>
        </div>
      </BaseSheet>

      <FollowUpModal v-if="followUpProjectId" :project-id="followUpProjectId" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useItemStore, type LeftoverPlan } from '@/stores/useItemStore'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import FollowUpModal from '@/components/items/FollowUpModal.vue'
import DateTimePicker from '@/components/ui/DateTimePicker.vue'
import { useNow } from '@/composables/useNow'
import {
  DAY_MS,
  defaultScheduleTimestamp,
  formatFullDateTime,
  formatMonthDay
} from '@/utils/scheduleGroups'
import { notifyError, notifyToast } from '@/utils/notify'
import type { Item, ProjectEnding } from '@/types'

const route = useRoute()
const store = useItemStore()
const now = useNow()

const projectId = computed(() => String(route.params.id ?? ''))
const project = computed(() => store.getProject(projectId.value))

/** 项目下所有未完成的下一步（可多条），按到期时间升序 */
const openItems = computed(() => store.getProjectOpenItems(projectId.value))

const hasPendingFollowUp = computed(() => {
  return store.pendingFollowUpProjects.some((p) => p.id === projectId.value)
})

const isStalled = computed(() => {
  return (
    !!project.value &&
    !project.value.archived &&
    openItems.value.length === 0 &&
    !hasPendingFollowUp.value
  )
})

const stalledDays = computed(() => {
  if (!project.value) return 0
  const since = project.value.stalledSince ?? project.value.createdAt
  return Math.max(0, Math.floor((now.value - since) / DAY_MS))
})

const doneItems = computed(() => {
  return store.items
    .filter((item) => item.projectId === projectId.value && item.status === 'done')
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
})

const followUpProjectId = computed(() => {
  const id = store.pendingFollowUpProjects.find((p) => p.id === projectId.value)?.id
  return id ?? null
})

const isDropped = computed(() => project.value?.endedReason === 'dropped')

// ============ 结束项目 / 重新打开 ============

const LEFTOVER_OPTIONS: { value: LeftoverPlan; label: string }[] = [
  { value: 'drop', label: '一并删除' },
  { value: 'someday', label: '移到以后再说' }
]

const endSheetOpen = ref(false)
const leftover = ref<LeftoverPlan>('drop')
const endingWith = ref<ProjectEnding | null>(null)
const endError = ref('')
const reopening = ref(false)

function openEndSheet() {
  leftover.value = 'drop'
  endError.value = ''
  endSheetOpen.value = true
}

function closeEndSheet() {
  if (endingWith.value) return
  endSheetOpen.value = false
}

async function endWith(ending: ProjectEnding) {
  const current = project.value
  if (!current || endingWith.value) return
  endingWith.value = ending
  endError.value = ''
  try {
    await store.endProject(current.id, ending, leftover.value)
    endSheetOpen.value = false
    notifyToast(ending === 'done' ? `「${current.title}」完成了` : `已放下「${current.title}」`, {
      tone: 'success'
    })
  } catch (err) {
    endError.value = (err as Error).message || '结束项目失败，请重试'
  } finally {
    endingWith.value = null
  }
}

async function reopen() {
  if (reopening.value) return
  reopening.value = true
  try {
    await store.reopenProject(projectId.value)
    notifyToast('项目重新打开了，先加一个下一步', { tone: 'success' })
  } catch (err) {
    notifyError(err, '重新打开失败，请稍后重试')
  } finally {
    reopening.value = false
  }
}

const completingId = ref<string | null>(null)
const nextFormOpen = ref(false)
const nextContent = ref('')
const nextTime = ref(defaultScheduleTimestamp())
const nextError = ref('')
const savingNext = ref(false)

watch(
  () => projectId.value,
  () => {
    nextFormOpen.value = false
    nextContent.value = ''
    nextError.value = ''
    nextTime.value = defaultScheduleTimestamp()
  }
)

function nextTimeText(item: Item) {
  const time = item.status === 'waiting' ? (item.followUpAt ?? item.scheduledAt) : item.scheduledAt
  return [
    time ? formatFullDateTime(time) : '',
    item.status === 'waiting' ? `等${item.waitingFor || '对方'}` : '',
    item.isHardTime ? '硬性时间' : ''
  ]
    .filter(Boolean)
    .join('，')
}

function openNextForm() {
  nextContent.value = ''
  nextTime.value = defaultScheduleTimestamp()
  nextError.value = ''
  nextFormOpen.value = true
}

function closeNextForm() {
  if (savingNext.value) return
  nextFormOpen.value = false
  nextError.value = ''
}

async function saveNextAction() {
  if (savingNext.value) return
  const content = nextContent.value.trim()
  if (!content) {
    nextError.value = '请填写下一个具体动作'
    return
  }
  const scheduledAt = nextTime.value
  if (!Number.isFinite(scheduledAt)) {
    nextError.value = '请为下一个动作选择时间'
    return
  }
  nextError.value = ''
  savingNext.value = true
  try {
    await store.addNextAction(projectId.value, { content, scheduledAt })
    nextFormOpen.value = false
  } catch (err) {
    nextError.value = (err as Error).message || '保存失败，请重试'
  } finally {
    savingNext.value = false
  }
}

async function undoComplete(itemId: string) {
  try {
    await store.uncompleteItem(itemId)
    notifyToast('已撤销，事项回到下一步', { tone: 'success' })
  } catch (err) {
    notifyError(err, '撤销失败，请稍后重试')
  }
}

async function completeNext(item: Item) {
  if (completingId.value) return
  completingId.value = item.id
  try {
    const result = await store.completeItem(item.id)
    // 只有完成项目最后一条下一步时，pendingFollowUpProjects 才会驱动 FollowUpModal 弹出
    if (!result.needsFollowUp) {
      notifyToast(`已完成「${item.content}」`, {
        tone: 'success',
        actionLabel: '撤销',
        duration: 6000,
        onAction: () => {
          void undoComplete(item.id)
        }
      })
    }
  } catch (err) {
    notifyError(err, '完成事项失败，请稍后重试')
  } finally {
    completingId.value = null
  }
}
</script>
