import { computed, ref } from 'vue'

export type UpdateStatus = 'idle' | 'checking' | 'latest' | 'updating' | 'unsupported' | 'error'

/**
 * PWA 手动检查更新。
 *
 * 项目用的是 vite-plugin-pwa 的 autoUpdate：新 Service Worker 安装后会自己接管。
 * 这里只负责主动向服务器要一次 sw.js，并区分「已是最新」和「发现更新，正在切换」。
 */
export function useAppUpdate() {
  const status = ref<UpdateStatus>('idle')

  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  const checkForUpdate = async () => {
    if (status.value === 'checking' || status.value === 'updating') return

    if (!('serviceWorker' in navigator)) {
      status.value = 'unsupported'
      return
    }

    status.value = 'checking'

    try {
      const registration = await navigator.serviceWorker.getRegistration()
      if (!registration) {
        status.value = 'unsupported'
        return
      }

      let foundUpdate = false
      const onUpdateFound = () => {
        foundUpdate = true
      }
      registration.addEventListener('updatefound', onUpdateFound)

      await registration.update()

      // 等新 SW 开始下载，最多 3 秒
      for (let i = 0; i < 15 && !foundUpdate; i++) {
        if (registration.installing) foundUpdate = true
        if (!foundUpdate) await sleep(200)
      }

      registration.removeEventListener('updatefound', onUpdateFound)

      if (!foundUpdate) {
        status.value = 'latest'
        return
      }

      status.value = 'updating'
      // autoUpdate 模式下新 SW 会自己 skipWaiting 并触发 controllerchange 刷新；
      // 这里再兜一层，避免个别浏览器不自动刷新。
      await sleep(1200)
      window.location.reload()
    } catch {
      status.value = 'error'
    }
  }

  const label = computed(() => {
    switch (status.value) {
      case 'checking':
        return '检查中…'
      case 'updating':
        return '正在更新…'
      default:
        return '检查更新'
    }
  })

  const hint = computed(() => {
    switch (status.value) {
      case 'latest':
        return '已是最新版本'
      case 'updating':
        return '发现新版本，正在切换'
      case 'unsupported':
        return '当前不是安装版，或浏览器不支持'
      case 'error':
        return '检查失败，请确认网络后重试'
      default:
        return ''
    }
  })

  const busy = computed(() => status.value === 'checking' || status.value === 'updating')

  return { status, label, hint, busy, checkForUpdate }
}
