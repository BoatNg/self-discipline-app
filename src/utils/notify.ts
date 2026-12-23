/** 把操作失败提示发到全局错误条（由 App.vue 监听并展示） */
export function notifyError(err: unknown, fallback = '操作失败，请稍后重试'): void {
  const message = err instanceof Error && err.message ? err.message : fallback
  window.dispatchEvent(new CustomEvent<string>('app-error', { detail: message }))
}

export interface AppToastOptions {
  tone?: 'success' | 'error'
  actionLabel?: string
  onAction?: () => void
  duration?: number
}

/** 全局轻提示：可带一个行内操作（如「撤销」） */
export function notifyToast(message: string, options: AppToastOptions = {}): void {
  window.dispatchEvent(
    new CustomEvent('app-toast', {
      detail: { message, ...options }
    })
  )
}
