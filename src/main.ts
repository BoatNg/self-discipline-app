import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import persistedstate from 'pinia-plugin-persistedstate'

import App from './App.vue'
import router from './router'
import { handleAuthRedirect } from './utils/authBoot'

const app = createApp(App)
const pinia = createPinia()
pinia.use(persistedstate)

app.use(pinia)
app.use(router)

/**
 * 先处理登录回调，再挂载应用。
 * 回调必须在路由守卫之前完成，否则一次性 code 会先被页面切换丢掉。
 */
async function bootstrap() {
  let authError: string | null = null
  try {
    authError = await handleAuthRedirect()
  } catch (err) {
    console.error('[登录回调] 处理失败:', (err as Error).message)
    authError = '登录回调处理失败，请重新登录'
  }

  app.mount('#app')

  if (authError) {
    window.dispatchEvent(new CustomEvent('cloud-auth-error', { detail: authError }))
  }
}

void bootstrap()
