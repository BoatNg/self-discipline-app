<template>
  <label class="flex min-h-[48px] cursor-pointer items-center justify-between gap-3">
    <span class="text-[15px] text-calm-900">
      硬性时间
      <span class="ml-1 text-[13px] text-calm-500">会议、预约、截止日</span>
    </span>
    <input :id="id" v-model="model" type="checkbox" class="switch" :disabled="disabled" />
  </label>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ modelValue: boolean; id?: string; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const model = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})
</script>
