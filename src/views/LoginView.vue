<template>
  <div class="login-screen">
    <!-- 主视觉：一次冲动涌起、落下，最后归于平静 -->
    <div class="login-hero">
      <h1 class="login-wordmark">一念</h1>
      <svg
        class="login-wave"
        viewBox="0 0 390 150"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path
          class="login-wave-far"
          d="M0 118C52 112 84 4 146 4c66 0 74 88 134 88 42 0 62-18 110-14v73H0Z"
        />
        <path
          class="login-wave-mid"
          d="M0 132C58 130 92 40 152 40c62 0 78 74 138 74 40 0 60-10 100-8v45H0Z"
        />
        <path
          class="login-wave-near"
          d="M0 142C62 142 98 78 156 78c60 0 82 54 142 54 38 0 56 2 92 2v17H0Z"
        />
      </svg>
    </div>

    <section class="login-panel" aria-label="登录">
      <div class="mx-auto w-full max-w-[380px]">
        <form class="space-y-3" novalidate @submit.prevent="handleSubmit">
          <div v-if="mode === 'phone'">
            <label for="login-phone" class="sr-only">手机号</label>
            <input
              id="login-phone"
              v-model="phone"
              type="tel"
              inputmode="numeric"
              maxlength="11"
              autocomplete="tel-national"
              placeholder="手机号"
              class="login-input"
              :aria-invalid="!!phoneError"
              :aria-describedby="phoneError ? 'login-phone-error' : undefined"
              @input="handlePhoneInput"
            />
            <p v-if="phoneError" id="login-phone-error" class="login-error" role="alert">
              {{ phoneError }}
            </p>
          </div>

          <div v-else>
            <label for="login-email" class="sr-only">邮箱</label>
            <input
              id="login-email"
              v-model="email"
              type="email"
              inputmode="email"
              autocomplete="email"
              placeholder="邮箱"
              class="login-input"
              :aria-invalid="!!emailError"
              :aria-describedby="emailError ? 'login-email-error' : undefined"
              @input="handleEmailInput"
            />
            <p v-if="emailError" id="login-email-error" class="login-error" role="alert">
              {{ emailError }}
            </p>
          </div>

          <div>
            <label for="login-code" class="sr-only">验证码</label>
            <div class="relative">
              <input
                id="login-code"
                v-model="code"
                type="text"
                inputmode="numeric"
                maxlength="6"
                autocomplete="one-time-code"
                placeholder="验证码"
                class="login-input login-input--code"
                @input="formError = ''"
              />
              <button
                type="button"
                class="login-code-btn"
                :disabled="sending || countdown > 0"
                :aria-busy="sending"
                @click="handleSendCode"
              >
                {{ codeButtonText }}
              </button>
            </div>
            <!-- 倒计时已能说明发送成功，文字只留给读屏 -->
            <p v-if="codeSent && countdown > 0" class="sr-only" role="status">验证码已发送</p>
          </div>

          <p v-if="formError" class="login-error" role="alert">{{ formError }}</p>

          <button
            type="submit"
            class="btn-primary !mt-6 min-h-[52px] w-full"
            :disabled="submitting"
            :aria-busy="submitting"
          >
            <span
              v-if="submitting"
              class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
              aria-hidden="true"
            ></span>
            {{ submitting ? '正在登录...' : '登录 / 注册' }}
          </button>
        </form>

        <button type="button" class="login-switch" @click="switchMode(otherMode)">
          {{ otherMode === 'email' ? '用邮箱登录' : '用手机号登录' }}
        </button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCloudStore, type OtpChannel } from '@/stores/useCloudStore'

const router = useRouter()
const route = useRoute()
const cloudStore = useCloudStore()

const mode = ref<OtpChannel>('phone')
const otherMode = computed<OtpChannel>(() => (mode.value === 'phone' ? 'email' : 'phone'))
const phone = ref('')
const email = ref('')
const code = ref('')

const phoneError = ref('')
const emailError = ref('')
const formError = ref('')

const countdown = ref(0)
const codeSent = ref(false)
let countdownTimer: ReturnType<typeof setInterval> | null = null

const sending = computed(() => cloudStore.sending)
const submitting = computed(() => cloudStore.signingIn)

const codeButtonText = computed(() => {
  if (sending.value) return '发送中...'
  if (countdown.value > 0) return `${countdown.value}s 后重发`
  return codeSent.value ? '重新发送' : '获取验证码'
})

const target = computed(() => (mode.value === 'phone' ? phone.value.trim() : email.value.trim()))

const clearCountdown = () => {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
  countdown.value = 0
}

const startCountdown = () => {
  clearCountdown()
  countdown.value = 60
  countdownTimer = setInterval(() => {
    countdown.value -= 1
    if (countdown.value <= 0) clearCountdown()
  }, 1000)
}

const switchMode = (next: OtpChannel) => {
  if (mode.value === next) return
  mode.value = next
  code.value = ''
  formError.value = ''
  phoneError.value = ''
  emailError.value = ''
  codeSent.value = false
  clearCountdown()
}

const handlePhoneInput = () => {
  phoneError.value = ''
  formError.value = ''
}

const handleEmailInput = () => {
  emailError.value = ''
  formError.value = ''
}

const validateTarget = (): boolean => {
  if (mode.value === 'phone') {
    if (!/^1\d{10}$/.test(target.value)) {
      phoneError.value = '请输入正确的 11 位手机号'
      return false
    }
    phoneError.value = ''
    return true
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target.value)) {
    emailError.value = '请输入正确的邮箱地址'
    return false
  }
  emailError.value = ''
  return true
}

const handleSendCode = async () => {
  formError.value = ''
  if (!validateTarget()) return
  try {
    await cloudStore.sendOtpCode(mode.value, target.value)
    codeSent.value = true
    startCountdown()
  } catch (err) {
    formError.value = (err as Error).message || '发送验证码失败，请稍后重试'
  }
}

const resolveRedirect = (): string => {
  const raw = route.query.redirect
  const value = typeof raw === 'string' ? raw : ''
  // 只允许站内路径，避免开放重定向
  if (value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/login')) {
    return value
  }
  return '/'
}

const handleSubmit = async () => {
  formError.value = ''
  if (!validateTarget()) return
  if (!code.value.trim()) {
    formError.value = '请输入验证码'
    return
  }
  try {
    await cloudStore.verifyOtpCode(mode.value, target.value, code.value)
    await router.replace(resolveRedirect())
  } catch (err) {
    formError.value = (err as Error).message || '登录失败，请重试'
  }
}

onMounted(() => {
  if (cloudStore.isSignedIn) void router.replace('/')
})

onUnmounted(() => {
  clearCountdown()
})
</script>

<style scoped>
/* 铺满视口并自行滚动，不受 App 主容器的宽度和内边距限制 */
.login-screen {
  @apply fixed inset-x-0 z-0 flex flex-col overflow-y-auto bg-calm-50;
  top: var(--vv-top, 0px);
  height: var(--vv-height, 100dvh);
}

.login-hero {
  @apply relative flex shrink-0 flex-col overflow-hidden bg-primary-800;
  height: clamp(250px, 41dvh, 380px);
}

.login-wordmark {
  @apply mx-auto w-full px-6 font-semibold text-white;
  max-width: 428px;
  padding-top: calc(env(safe-area-inset-top, 0px) + clamp(24px, 6dvh, 56px));
  font-size: 52px;
  line-height: 1.2;
}

.login-wave {
  @apply absolute inset-x-0 w-full;
  bottom: -1px;
  height: 46%;
  transform-origin: bottom;
  animation: wave-settle 1.8s cubic-bezier(0.22, 0.61, 0.36, 1) both;
}

.login-wave-far {
  fill: theme('colors.primary.700');
}

.login-wave-mid {
  fill: theme('colors.primary.500');
}

.login-wave-near {
  fill: theme('colors.calm.50');
}

/* 进场只播放一次：浪从高处落下来 */
@keyframes wave-settle {
  from {
    transform: scaleY(1.5);
  }
  to {
    transform: none;
  }
}

.login-panel {
  @apply flex-1 px-6 pt-8;
  padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 24px);
}

.login-switch {
  @apply mx-auto mt-3 flex min-h-[44px] items-center px-4 text-[14px] text-calm-600
         transition-colors duration-200 hover:text-calm-900;
}

.login-input {
  @apply h-[52px] w-full rounded-xl border border-calm-300 bg-white px-4 text-[16px] text-calm-900
         transition-colors duration-200 placeholder:text-calm-500
         hover:border-calm-400
         focus:border-primary-600 focus:outline-none focus:ring-1 focus:ring-primary-600;
}

.login-input[aria-invalid='true'] {
  @apply border-clay-500 focus:ring-clay-500;
}

.login-input--code {
  @apply tabular-nums;
  padding-right: 124px;
}

.login-code-btn {
  @apply absolute inset-y-1 right-1 rounded-lg px-3 text-[14px] font-medium tabular-nums
         text-primary-700 transition-colors duration-200 hover:bg-primary-50
         disabled:pointer-events-none disabled:text-calm-500;
}

.login-error {
  @apply mt-1.5 text-[13px] text-clay-600;
}
</style>
