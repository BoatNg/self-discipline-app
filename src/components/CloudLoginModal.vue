<template>
  <div
    v-if="isOpen"
    class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50"
    @click.self="handleClose"
  >
    <div class="bg-white rounded-2xl p-6 w-full max-w-md">
      <div class="flex items-center justify-between mb-4">
        <h3 class="text-lg font-medium text-calm-800">登录云同步</h3>
        <button class="text-calm-400 text-xl leading-none" @click="handleClose">✕</button>
      </div>

      <div class="text-5xl text-center mb-4">☁️</div>

      <p class="text-sm text-calm-500 mb-5 text-center">
        登录后可以把任务、打卡记录和念备份到云端，换手机或换浏览器时一键恢复。
      </p>

      <p v-if="errorMessage" class="text-xs text-clay-500 mb-3 text-center">{{ errorMessage }}</p>

      <button class="btn-primary w-full" :disabled="signingIn" @click="handleWorkBuddy">
        {{ signingIn ? '正在跳转...' : '使用 WorkBuddy 账号登录' }}
      </button>

      <p class="text-xs text-calm-400 mt-4 text-center leading-relaxed">
        将跳转到 WorkBuddy 完成授权，无需注册、无需设置密码。<br />
        不登录也能正常使用全部本地功能。
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useCloudStore } from '@/stores/useCloudStore'

const props = defineProps<{ isOpen: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const cloudStore = useCloudStore()

const errorMessage = ref('')
const signingIn = computed(() => cloudStore.signingIn)

watch(
  () => props.isOpen,
  (open) => {
    if (open) {
      errorMessage.value = cloudStore.authError ?? ''
      cloudStore.authError = null
    }
  }
)

/** WorkBuddy 账号登录：整页跳转，回调由 main.ts 启动时统一处理 */
const handleWorkBuddy = async () => {
  errorMessage.value = ''
  try {
    await cloudStore.signInWithWorkBuddy()
  } catch (err) {
    errorMessage.value = (err as Error).message || '发起登录失败'
  }
}

const handleClose = () => {
  if (signingIn.value) return
  emit('close')
}
</script>
