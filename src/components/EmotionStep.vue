<template>
  <div class="flex flex-1 flex-col">
    <h1 class="focus-title mt-4">你感受到什么？</h1>

    <div class="mt-6 flex gap-6" role="group" aria-label="情绪分类">
      <button
        v-for="cat in emotionCategories"
        :key="cat.name"
        type="button"
        class="min-h-[44px] border-b-2 text-[16px] transition-colors duration-200"
        :class="
          currentCategory === cat.name
            ? 'border-white font-semibold text-white'
            : 'border-transparent text-primary-200'
        "
        :aria-pressed="currentCategory === cat.name"
        @click="currentCategory = cat.name"
      >
        {{ cat.name }}
      </button>
    </div>

    <div class="mt-5 flex flex-wrap gap-2.5">
      <button
        v-for="emotion in currentCategoryEmotions"
        :key="emotion.id"
        type="button"
        class="min-h-[48px] rounded-full px-5 text-[17px] transition-colors duration-200"
        :class="
          selectedEmotions.includes(emotion.id)
            ? 'bg-primary-300 font-medium text-primary-900'
            : 'bg-primary-700 text-white'
        "
        :aria-pressed="selectedEmotions.includes(emotion.id)"
        @click="toggleEmotion(emotion.id)"
      >
        {{ emotion.text }}
      </button>
    </div>

    <!-- 只解释刚点的那一个 -->
    <p class="mt-5 min-h-[48px] text-[15px] leading-relaxed text-primary-100" aria-live="polite">
      {{ lastPicked?.desc }}
    </p>

    <div class="mt-auto">
      <p
        v-if="selectedEmotionItems.length > 0"
        class="mb-3 text-center text-[14px] text-primary-200"
      >
        {{ selectedEmotionItems.map((item) => item.text).join('、') }}
      </p>
      <button
        type="button"
        :disabled="selectedEmotions.length === 0 || submitting"
        :aria-busy="submitting"
        class="btn-invert"
        @click="completeAndGo"
      >
        {{ submitting ? '保存中...' : '完成' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, inject } from 'vue'
import { useRouter } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { notifyError } from '@/utils/notify'

const router = useRouter()
const store = useUrgeStore()

const getRouteParams = inject<() => any>('getRouteParams')

const emotionCategories = [
  {
    name: '愤怒',
    items: [
      { id: 'anger_annoyance', text: '烦扰', desc: '小事引起的短暂不悦，接近但未到敌意' },
      { id: 'anger_anger', text: '生气', desc: '对阻碍或不公产生的对抗性情绪反应' },
      { id: 'anger_rage', text: '暴怒', desc: '失控的极端愤怒，伴有攻击冲动' },
      { id: 'anger_resentment', text: '怨恨', desc: '对长期不公的持续不满和敌意（愤怒+厌恶）' },
      { id: 'anger_contempt', text: '轻蔑', desc: '带有优越感的愤怒，藐视他人（愤怒+厌恶）' },
      { id: 'anger_envy', text: '嫉妒', desc: '对他人优势的不甘与痛苦（愤怒+悲伤）' }
    ]
  },
  {
    name: '恐惧',
    items: [
      { id: 'fear_apprehension', text: '担忧', desc: '对未来具体事件的轻微不安' },
      { id: 'fear_fear', text: '害怕', desc: '面对可识别威胁时的防御性恐惧' },
      { id: 'fear_terror', text: '惊恐', desc: '极度的、压倒性的恐惧感' },
      { id: 'fear_anxiety', text: '焦虑', desc: '对未来或未知的持续过度担忧（恐惧+期待）' },
      { id: 'fear_helpless', text: '无助', desc: '感觉自己无法控制或应对情境' }
    ]
  },
  {
    name: '悲伤',
    items: [
      { id: 'sad_pensiveness', text: '低落', desc: '轻微的情绪下降或沉思' },
      { id: 'sad_sadness', text: '悲伤', desc: '对损失、挫折的自然情绪反应' },
      { id: 'sad_grief', text: '悲痛', desc: '深刻持久的悲伤，常伴随生理反应' },
      { id: 'sad_frustration', text: '沮丧', desc: '期望落空后的灰心与无力感（悲伤+惊讶）' },
      { id: 'sad_disappointment', text: '失望', desc: '期待与现实不符产生的挫败（悲伤+惊讶）' },
      { id: 'sad_remorse', text: '悔恨', desc: '对自己过去行为的痛苦反思（悲伤+厌恶）' },
      { id: 'sad_despair', text: '绝望', desc: '对未来完全丧失信心' }
    ]
  },
  {
    name: '厌恶',
    items: [
      { id: 'disgust_boredom', text: '厌烦', desc: '对重复或无趣事物的轻微排斥' },
      { id: 'disgust_disgust', text: '厌恶', desc: '对令人反感事物的回避与排斥反应' },
      { id: 'disgust_loathing', text: '憎恶', desc: '极端的反感与深深的排斥' },
      { id: 'disgust_shame', text: '羞耻', desc: '将自己的行为或状态视为厌恶对象' },
      { id: 'disgust_embarrassment', text: '尴尬', desc: '社交中因不恰当而产生的不适感' }
    ]
  }
]

const currentCategory = ref(emotionCategories[0].name)

const currentCategoryEmotions = computed(() => {
  const cat = emotionCategories.find((c) => c.name === currentCategory.value)
  return cat ? cat.items : []
})

const selectedEmotions = ref<string[]>([])

const selectedEmotionItems = computed(() => {
  const items: { id: string; text: string; desc: string }[] = []
  for (const cat of emotionCategories) {
    for (const item of cat.items) {
      if (selectedEmotions.value.includes(item.id)) {
        items.push(item)
      }
    }
  }
  return items
})

// 最近一次选中的情绪，用来显示它的解释
const lastPicked = computed(() => {
  const id = selectedEmotions.value[selectedEmotions.value.length - 1]
  return selectedEmotionItems.value.find((item) => item.id === id)
})

const toggleEmotion = (id: string) => {
  const index = selectedEmotions.value.indexOf(id)
  if (index === -1) {
    selectedEmotions.value.push(id)
  } else {
    selectedEmotions.value.splice(index, 1)
  }
}

const submitting = ref(false)

const completeAndGo = async () => {
  if (submitting.value) return
  const emotionTexts = selectedEmotions.value
    .map((id) => {
      for (const category of emotionCategories) {
        const found = category.items.find((item) => item.id === id)
        if (found) return found.text
      }
      return id
    })
    .filter(Boolean)

  submitting.value = true
  try {
    await store.setEmotionTag(emotionTexts.join('|'))
    await store.markInterventionCompleted()

    const routeParams = getRouteParams ? getRouteParams() : {}
    const taskIdFromRoute = routeParams.taskIdFromRoute
    const urgeLogId = routeParams.urgeLogId

    const query: Record<string, string> = {}
    if (taskIdFromRoute) query.taskId = taskIdFromRoute
    if (urgeLogId) query.urgeId = urgeLogId

    await router.push({ path: '/result', query })
  } catch (err) {
    notifyError(err, '保存失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}
</script>
