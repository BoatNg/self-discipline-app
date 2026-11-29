<template>
  <div
    v-if="isOpen"
    class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50"
    @click.self="handleClose"
  >
    <div class="bg-white rounded-2xl p-6 w-full max-w-md">
      <div class="flex items-center justify-between mb-4">
        <h3 class="text-lg font-medium text-calm-800">登录 / 注册</h3>
        <button class="text-calm-400 text-xl leading-none" @click="handleClose">✕</button>
      </div>

      <p class="text-sm text-calm-500 mb-5">
        登录后可以把任务、打卡记录和念同步到云端，换设备也能恢复。
      </p>

      <form @submit.prevent="handleSubmit" class="space-y-3">
        <div>
          <input
            v-model="phone"
            type="tel"
            inputmode="numeric"
            maxlength="11"
            placeholder="手机号（大陆 11 位）"
            class="w-full p-3 border border-calm-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-300"
            @input="phoneError = ''"
          />
          <p v-if="phoneError" class="text-xs text-red-500 mt-1">{{ phoneError }}</p>
        </div>

        <div class="flex space-x-2">
          <input
            v-model="code"
            type="text"
            inputmode="numeric"
            maxlength="6"
            placeholder="短信验证码"
            class="flex-1 min-w-0 p-3 border border-calm-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-300"
          />
          <button
            type="button"
            class="btn-secondary px-3 text-sm whitespace-nowrap"
            :disabled="countdown > 0 || sending"
            @click="handleSend"
          >
            {{ sending ? '发送中' : countdown > 0 ? `${countdown}s` : '获取验证码' }}
          </button>
        </div>

        <p v-if="errorMessage" class="text-xs text-red-500">{{ errorMessage }}</p>

        <button type="submit" class="btn-primary w-full" :disabled="submitting">
          {{ submitting ? '登录中...' : '登录 / 注册' }}
        </button>
      </form>

      <div class="flex items-center my-4">
        <div class="flex-1 h-px bg-calm-100"></div>
        <span class="px-3 text-xs text-calm-400">或</span>
        <div class="flex-1 h-px bg-calm-100"></div>
      </div>

      <button class="btn-secondary w-full" :disabled="signingIn" @click="handleWorkBuddy">
        {{ signingIn ? '正在跳转...' : '使用 WorkBuddy 登录' }}
      </button>

      <p class="text-xs text-calm-400 mt-4 text-center">
        未注册的手机号验证通过后会自动创建账号，无需设置密码。
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useCloudStore } from '@/stores/useCloudStore'

const props = defineProps<{ isOpen: boolean }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'success'): void }>()

const cloudStore = useCloudStore()

const phone = ref('')
const code = ref('')
const phoneError = ref('')
const errorMessage = ref('')
const sending = ref(false)
const submitting = ref(false)
const countdown = ref(0)

let countdownTimer: number | null = null

const signingIn = computed(() => cloudStore.signingIn)

const stopCountdown = () => {
  if (countdownTimer !== null) {
    window.clearInterval(countdownTimer)
    countdownTimer = null
  }
}

const startCountdown = () => {
  countdown.value = 60
  stopCountdown()
  countdownTimer = window.setInterval(() => {
    countdown.value -= 1
    if (countdown.value <= 0) stopCountdown()
  }, 1000)
}

watch(
  () => props.isOpen,
  (open) => {
    if (open) {
      errorMessage.value = cloudStore.authError ?? ''
      phoneError.value = ''
      code.value = ''
      cloudStore.authError = null
    }
  }
)

const handleSend = async () => {
  errorMessage.value = ''
  sending.value = true
  try {
    await cloudStore.sendLoginCode(phone.value)
    startCountdown()
  } catch (err) {
    const message = (err as Error).message || '验证码发送失败'
    if (message.includes('手机号')) phoneError.value = message
    else errorMessage.value = message
  } finally {
    sending.value = false
  }
}

const handleSubmit = async () => {
  errorMessage.value = ''
  submitting.value = true
  try {
    await cloudStore.verifyLoginCode(phone.value, code.value)
    emit('success')
    emit('close')
  } catch (err) {
    errorMessage.value = (err as Error).message || '登录失败，请重试'
  } finally {
    submitting.value = false
  }
}

const handleWorkBuddy = async () => {
  errorMessage.value = ''
  try {
    await cloudStore.signInWithWorkBuddy()
  } catch (err) {
    errorMessage.value = (err as Error).message || '发起登录失败'
  }
}

const handleClose = () => {
  if (submitting.value || sending.value) return
  emit('close')
}

onUnmounted(stopCountdown)
</script>
