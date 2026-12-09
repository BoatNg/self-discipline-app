<template>
  <div class="contribution-heatmap">
    <div class="mb-4 flex items-baseline justify-between gap-3">
      <h2 class="text-[16px] font-semibold tracking-tight text-calm-900">近一年</h2>
      <span class="text-[12px] text-calm-500">
        成功 <span class="font-semibold text-primary-700">{{ data.successDays }}</span> 天
      </span>
    </div>

    <div class="flex gap-1.5">
      <!-- 星期标签 -->
      <div class="heatmap-weekdays shrink-0 text-[10px] text-calm-400">
        <span v-for="(label, i) in weekdayLabels" :key="i">{{ label }}</span>
      </div>

      <div ref="scroller" class="heatmap-scroller min-w-0 flex-1 overflow-x-auto">
        <div class="inline-flex flex-col">
          <!-- 月份标签 -->
          <div class="heatmap-months relative text-[10px] text-calm-400">
            <span
              v-for="label in data.monthLabels"
              :key="label.weekIndex"
              class="absolute top-0 whitespace-nowrap"
              :style="{ left: label.weekIndex * STEP + 'px' }"
              >{{ label.text }}</span
            >
          </div>

          <!-- 方块网格 -->
          <div class="heatmap-grid">
            <div v-for="(week, w) in data.weeks" :key="w" class="heatmap-week">
              <button
                v-for="day in week"
                :key="day.dateKey"
                type="button"
                class="heatmap-cell"
                :class="[
                  day.isFuture ? 'invisible' : levelClass[day.level],
                  selected?.dateKey === day.dateKey ? 'is-selected' : ''
                ]"
                :disabled="day.isFuture"
                :aria-label="describe(day)"
                @click="selected = day"
              ></button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="mt-4 flex items-center justify-between gap-3 border-t border-calm-200 pt-3">
      <p class="min-w-0 truncate text-[12px] text-calm-600">
        <template v-if="selected">{{ describe(selected) }}</template>
      </p>
      <div class="flex shrink-0 items-center gap-1 text-[10px] text-calm-400">
        <span class="mr-0.5">少</span>
        <span v-for="lv in 5" :key="lv" class="heatmap-cell" :class="levelClass[lv - 1]"></span>
        <span class="ml-0.5">多</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import type { HeatmapData, HeatmapDay } from '@/utils/heatmap'

const props = defineProps<{ data: HeatmapData }>()

// 单元格 12px + 间距 3px，与样式保持一致
const STEP = 15

const weekdayLabels = ['', '一', '', '三', '', '五', '']

const levelClass = [
  'bg-calm-100',
  'bg-primary-200',
  'bg-primary-300',
  'bg-primary-500',
  'bg-primary-700'
]

const scroller = ref<HTMLElement | null>(null)
const selected = ref<HeatmapDay | null>(null)

const pickToday = () => {
  selected.value = props.data.weeks.flat().find((d) => d.isToday) ?? null
}

const describe = (day: HeatmapDay) => {
  const d = day.date
  const dateText = `${d.getMonth() + 1}月${d.getDate()}日`
  if (day.activeCount === 0) return `${dateText} · 没有进行中的任务`
  const parts = [`成功 ${day.successCount}`]
  if (day.failureCount > 0) parts.push(`失败 ${day.failureCount}`)
  const pending = day.activeCount - day.successCount - day.failureCount
  if (pending > 0) parts.push(`未进行 ${pending}`)
  return `${dateText} · ${parts.join(' / ')}`
}

// 默认滚到最右侧（最近的几周）
const scrollToLatest = async () => {
  await nextTick()
  if (scroller.value) scroller.value.scrollLeft = scroller.value.scrollWidth
}

onMounted(() => {
  pickToday()
  scrollToLatest()
})

watch(
  () => props.data,
  () => {
    const key = selected.value?.dateKey
    selected.value = props.data.weeks.flat().find((d) => d.dateKey === key) ?? null
    if (!selected.value) pickToday()
  }
)
</script>

<style scoped>
.heatmap-weekdays {
  display: grid;
  grid-template-rows: repeat(7, 12px);
  row-gap: 3px;
  /* 与月份标签行对齐 */
  padding-top: 18px;
  line-height: 12px;
}

.heatmap-months {
  height: 18px;
  line-height: 12px;
}

.heatmap-grid {
  display: flex;
  gap: 3px;
}

.heatmap-week {
  display: grid;
  grid-template-rows: repeat(7, 12px);
  row-gap: 3px;
}

.heatmap-cell {
  display: block;
  width: 12px;
  height: 12px;
  border-radius: 3px;
  outline: 1px solid rgba(21, 25, 23, 0.04);
  outline-offset: -1px;
}

.heatmap-cell.is-selected {
  outline: 1.5px solid #151917;
  outline-offset: 0;
}

.heatmap-scroller {
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}

.heatmap-scroller::-webkit-scrollbar {
  display: none;
}
</style>
