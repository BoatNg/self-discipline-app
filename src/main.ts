import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { rememberShareCode } from './utils/shareCode'
import { clearLegacyLocalStorage } from './utils/legacyCleanup'
import { finishBoot } from './utils/boot'
import { useCloudStore } from './stores/useCloudStore'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

/**
 * 旧版本 localStorage 业务数据已作废，先清理；
 * 再补齐 sharecode（托管方要求 URL 带着它），最后启动登录态恢复。
 * 路由守卫会等待同一个初始化 Promise；业务数据在登录后从云端加载。
 */
clearLegacyLocalStorage()
rememberShareCode()
void useCloudStore().init()

app.mount('#app')
void finishBoot(router)
