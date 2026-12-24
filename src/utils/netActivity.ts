import { readonly, ref } from 'vue'

/** 请求等这么久还没回应就放弃，按钮不会一直转下去 */
export const REQUEST_TIMEOUT_MS = 20_000

const inFlight = ref(0)

/** 正在进行的写请求数，全局「保存中」提示据此显示 */
export const pendingWrites = readonly(inFlight)

/** 包住一次写库操作，计入「保存中」 */
export async function trackWrite<T>(work: PromiseLike<T>): Promise<T> {
  inFlight.value += 1
  try {
    return await work
  } finally {
    inFlight.value -= 1
  }
}

/** 超时被放弃的请求。云服务 SDK 会把它包成 kind=network 的错误，放在 cause 里 */
export class RequestTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`等了 ${Math.round(timeoutMs / 1000)} 秒没有回应`)
    this.name = 'TimeoutError'
  }
}

/**
 * 给 fetch 加上超时。网络卡住时浏览器自己可能要等好几分钟才报错，
 * 这期间按钮一直是「保存中」，用户只会觉得卡死了。
 */
export function createTimedFetch(timeoutMs = REQUEST_TIMEOUT_MS): typeof fetch {
  return async (input, init) => {
    const controller = new AbortController()
    const outer =
      init?.signal ??
      (typeof Request !== 'undefined' && input instanceof Request ? input.signal : null)
    const forward = () => controller.abort(outer?.reason)
    if (outer?.aborted) forward()
    else outer?.addEventListener('abort', forward, { once: true })

    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)

    try {
      // 调用时再取全局 fetch：测试或其他代码可能替换了它
      return await globalThis.fetch(input, { ...init, signal: controller.signal })
    } catch (err) {
      if (timedOut) throw new RequestTimeoutError(timeoutMs)
      throw err
    } finally {
      clearTimeout(timer)
      outer?.removeEventListener('abort', forward)
    }
  }
}
