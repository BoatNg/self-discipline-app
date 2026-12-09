import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import persistedstate from 'pinia-plugin-persistedstate'

import App from './App.vue'
import router from './router'
import { CLOUD_ENABLED } from './config/features'
import { handleAuthRedirect } from './utils/authBoot'
import { rememberShareCode } from './utils/shareCode'

const app = createApp(App)
const pinia = createPinia()
pinia.use(persistedstate)

app.use(pinia)
app.use(router)

/**
 * 先补齐 sharecode（托管方要求 URL 带着它），再处理登录回调，最后挂载应用。
 * 回调必须在路由守卫之前完成，否则一次性 code 会先被页面切换丢掉。
 */
async function bootstrap() {
  rememberShareCode()

  let authError: string | null = null
  if (CLOUD_ENABLED) {
    try {
      authError = await handleAuthRedirect()
    } catch (err) {
      console.error('[登录回调] 处理失败:', (err as Error).message)
      authError = '登录回调处理失败，请重新登录'
    }
  }

  app.mount('#app')

  if (authError) {
    window.dispatchEvent(new CustomEvent('cloud-auth-error', { detail: authError }))
  }
}

void bootstrap()
