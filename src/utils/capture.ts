/** 打开全局快速捕获浮层（由 App.vue 监听） */
export const CAPTURE_EVENT = 'open-capture'

export function openCapture(): void {
  window.dispatchEvent(new CustomEvent(CAPTURE_EVENT))
}
