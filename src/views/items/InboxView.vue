<template>
  <div class="pt-2">
    <EmptyState
      v-if="store.inboxCount === 0"
      art="clear"
      title="收件箱清空了"
      hint="每条都有了去处，可以安心去做事"
    >
      <router-link to="/items" class="btn-primary">去日程</router-link>
    </EmptyState>

    <EmptyState
      v-else-if="!current"
      :title="`剩下的 ${store.inboxCount} 条先跳过了`"
      hint="想继续处理时再回来"
    >
      <button type="button" class="btn-primary" @click="resumeSkipped">继续处理</button>
    </EmptyState>

    <!-- 一次一条，一屏一问 -->
    <section v-else>
      <p class="text-[14px] tabular-nums text-calm-500">还剩 {{ remainingCount }} 条</p>
      <h2 class="mt-2 break-words text-[26px] font-semibold leading-snug text-calm-900">
        {{ current.content }}
      </h2>

      <template v-if="step === 'needAction'">
        <p class="mt-2 text-[16px] text-calm-600">这条还需要行动吗？</p>
        <div class="mt-6 space-y-2.5">
          <button type="button" class="choice" :disabled="busy" @click="step = 'multi'">
            需要
          </button>
          <button type="button" class="choice" :disabled="busy" @click="step = 'noAction'">
            不需要
          </button>
        </div>
        <button type="button" class="btn-text mt-2" :disabled="busy" @click="skipCurrent">
          先跳过
        </button>
      </template>

      <template v-else-if="step === 'noAction'">
        <p class="mt-2 text-[16px] text-calm-600">那它怎么处理？</p>
        <div class="mt-6 space-y-2.5">
          <button
            type="button"
            class="choice"
            :disabled="busy"
            @click="runAction(() => store.moveToSomeday(current!.id))"
          >
            以后再说
          </button>
          <button
            type="button"
            class="choice"
            :disabled="busy"
            @click="runAction(() => store.dropItem(current!.id))"
          >
            删除
          </button>
        </div>
        <button type="button" class="btn-text mt-2" :disabled="busy" @click="step = 'needAction'">
          上一步
        </button>
      </template>

      <template v-else-if="step === 'multi'">
        <p class="mt-2 text-[16px] text-calm-600">需要多个行动才能完成吗？</p>
        <div class="mt-6 space-y-2.5">
          <button type="button" class="choice" :disabled="busy" @click="step = 'single'">
            否，单个行动
          </button>
          <button type="button" class="choice" :disabled="busy" @click="goCreateProject">
            是，建成项目
          </button>
        </div>
        <button type="button" class="btn-text mt-2" :disabled="busy" @click="step = 'needAction'">
          上一步
        </button>
      </template>

      <template v-else-if="step === 'single'">
        <p class="mt-2 text-[16px] text-calm-600">这一步怎么安排？</p>
        <div class="mt-6 space-y-2.5">
          <button
            type="button"
            class="choice"
            :disabled="busy"
            @click="runAction(() => store.completeItem(current!.id))"
          >
            两分钟内做完
          </button>
          <button type="button" class="choice" :disabled="busy" @click="step = 'schedule'">
            定个时间
          </button>
          <button type="button" class="choice" :disabled="busy" @click="step = 'delegate'">
            委派出去
          </button>
          <button
            type="button"
            class="choice"
            :disabled="busy"
            @click="runAction(() => store.moveToSomeday(current!.id))"
          >
            不急，以后再说
          </button>
        </div>
        <button type="button" class="btn-text mt-2" :disabled="busy" @click="step = 'multi'">
          上一步
        </button>
      </template>

      <template v-else-if="step === 'schedule'">
        <p class="mt-2 text-[16px] text-calm-600">什么时候做？</p>
        <div class="mt-6 space-y-3">
          <DateTimePicker
            id="inbox-schedule-time"
            v-model="scheduleValue"
            aria-label="计划时间"
            :disabled="busy"
          />
          <HardTimeCheck id="inbox-schedule-hard" v-model="scheduleHard" :disabled="busy" />
          <button
            type="button"
            class="btn-primary min-h-[52px] w-full"
            :disabled="busy"
            @click="submitSchedule"
          >
            加入日程
          </button>
        </div>
        <button type="button" class="btn-text mt-2" :disabled="busy" @click="step = 'single'">
          上一步
        </button>
      </template>

      <template v-else>
        <p class="mt-2 text-[16px] text-calm-600">交给谁，什么时候跟进？</p>
        <div class="mt-6 space-y-3">
          <input
            id="inbox-waiting-for"
            v-model="waitingFor"
            type="text"
            autocomplete="off"
            aria-label="跟进对象"
            placeholder="例如：张三"
            class="field-input"
            :disabled="busy"
          />
          <DateTimePicker
            id="inbox-followup-time"
            v-model="followUpValue"
            aria-label="跟进时间"
            :disabled="busy"
          />
          <button
            type="button"
            class="btn-primary min-h-[52px] w-full"
            :disabled="busy"
            @click="submitDelegate"
          >
            记下跟进
          </button>
        </div>
        <button type="button" class="btn-text mt-2" :disabled="busy" @click="step = 'single'">
          上一步
        </button>
      </template>

      <p v-if="error" class="mt-3 text-[14px] text-clay-600" role="alert">{{ error }}</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useItemStore } from '@/stores/useItemStore'
import EmptyState from '@/components/ui/EmptyState.vue'
import DateTimePicker from '@/components/ui/DateTimePicker.vue'
import HardTimeCheck from '@/components/ui/HardTimeCheck.vue'
import { defaultScheduleTimestamp } from '@/utils/scheduleGroups'

type Step = 'needAction' | 'noAction' | 'multi' | 'single' | 'schedule' | 'delegate'

const router = useRouter()
const store = useItemStore()

const step = ref<Step>('needAction')
const skippedIds = ref<string[]>([])
const busy = ref(false)
const error = ref('')
const scheduleValue = ref(defaultScheduleTimestamp())
const scheduleHard = ref(false)
const waitingFor = ref('')
const followUpValue = ref(defaultScheduleTimestamp())

const current = computed(() => {
  return store.inboxItems.find((item) => !skippedIds.value.includes(item.id)) ?? null
})

const remainingCount = computed(() => {
  return store.inboxItems.filter((item) => !skippedIds.value.includes(item.id)).length
})

watch(
  () => current.value?.id,
  () => {
    step.value = 'needAction'
    error.value = ''
    scheduleValue.value = defaultScheduleTimestamp()
    scheduleHard.value = false
    waitingFor.value = ''
    followUpValue.value = defaultScheduleTimestamp()
  }
)

// 清空后清掉跳过记录，下次新收进来的条目正常出现
watch(
  () => store.inboxCount,
  (count) => {
    if (count === 0) skippedIds.value = []
  }
)

function skipCurrent() {
  if (!current.value) return
  if (!skippedIds.value.includes(current.value.id)) {
    skippedIds.value = [...skippedIds.value, current.value.id]
  }
}

function resumeSkipped() {
  skippedIds.value = []
}

function goCreateProject() {
  if (!current.value) return
  void router.push({
    path: '/items/project/create',
    query: { itemId: current.value.id, from: 'inbox' }
  })
}

async function runAction(action: () => Promise<unknown>) {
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

async function submitSchedule() {
  if (!current.value) return
  const ts = scheduleValue.value
  if (!Number.isFinite(ts)) {
    error.value = '请选择计划时间'
    return
  }
  await runAction(() =>
    store.scheduleItem(current.value!.id, ts, { isHardTime: scheduleHard.value })
  )
}

async function submitDelegate() {
  if (!current.value) return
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
  await runAction(() => store.delegateItem(current.value!.id, person, ts))
}
</script>

<style scoped>
.choice {
  @apply flex min-h-[56px] w-full items-center rounded-xl border border-calm-300 bg-white px-4
         text-left text-[17px] text-calm-900 transition-colors duration-200
         active:border-primary-600 active:bg-primary-50 disabled:opacity-45;
}
</style>
