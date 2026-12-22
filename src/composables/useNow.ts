import { onMounted, onUnmounted, ref } from 'vue'

/**
 * 当前时间（默认每 30 秒刷新，并在回到前台 / 窗口聚焦时立即刷新）。
 * 用于应用内到点提醒与停滞天数展示。
 */
export function useNow(intervalMs = 30_000) {
  const now = ref(Date.now())
  let timer: ReturnType<typeof setInterval> | null = null

  const refresh = () => {
    now.value = Date.now()
  }

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') refresh()
  }

  onMounted(() => {
    timer = setInterval(refresh, intervalMs)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('focus', refresh)
  })

  onUnmounted(() => {
    if (timer) clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    window.removeEventListener('focus', refresh)
  })

  return now
}
