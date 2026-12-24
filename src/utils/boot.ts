import type { Router } from 'vue-router'
import { useCloudStore } from '@/stores/useCloudStore'
import { useItemStore } from '@/stores/useItemStore'
import { useUrgeStore } from '@/stores/useUrgeStore'

/** 开屏控制器，由 src/splash.html 的内联脚本挂到 window 上 */
interface Splash {
  show(state: 'loading' | 'slow' | 'failed', message?: string): void
  hide(): void
  reload(): void
}

declare global {
  interface Window {
    __splash?: Splash
  }
}

/**
 * 首个页面就绪后撤掉开屏。
 * 已登录但数据没拉到时停在失败状态：否则会显示「还没有任务」，让人以为数据丢了。
 */
export async function finishBoot(router: Router): Promise<void> {
  try {
    await router.isReady()
  } catch (err) {
    console.warn('[启动] 页面加载失败:', (err as Error).message)
    window.__splash?.show('failed')
    return
  }
  const dataReady = useUrgeStore().loaded && useItemStore().loaded
  if (useCloudStore().isSignedIn && !dataReady) {
    window.__splash?.show('failed', '数据没加载出来，检查网络后再试')
    return
  }
  window.__splash?.hide()
}
