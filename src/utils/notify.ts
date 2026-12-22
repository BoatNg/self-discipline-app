/** 把操作失败提示发到全局错误条（由 App.vue 监听并展示） */
export function notifyError(err: unknown, fallback = '操作失败，请稍后重试'): void {
  const message = err instanceof Error && err.message ? err.message : fallback
  window.dispatchEvent(new CustomEvent<string>('app-error', { detail: message }))
}
