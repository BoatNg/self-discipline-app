// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createTimedFetch,
  pendingWrites,
  REQUEST_TIMEOUT_MS,
  RequestTimeoutError,
  trackWrite
} from '@/utils/netActivity'
import { toFriendlyMessage } from '@/utils/cloud'
import { usePending } from '@/composables/usePending'

const realFetch = globalThis.fetch

/** 一个只在被取消时才结束的请求：模拟网络卡住 */
const hangingFetch = vi.fn(
  (_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(new DOMException('The operation was aborted.', 'AbortError'))
      })
    })
)

afterEach(() => {
  globalThis.fetch = realFetch
  hangingFetch.mockClear()
  vi.useRealTimers()
})

describe('请求超时', () => {
  it('卡住的请求到点被放弃，报超时而不是一直等', async () => {
    vi.useFakeTimers()
    globalThis.fetch = hangingFetch as typeof fetch
    const request = createTimedFetch()('https://x/.cloud/database/rest/items', { method: 'PATCH' })
    const outcome = request.then(
      () => 'ok',
      (err: Error) => err
    )

    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1)
    expect(hangingFetch.mock.calls[0][1]?.signal?.aborted).toBe(false)

    await vi.advanceTimersByTimeAsync(1)
    const err = await outcome
    expect(err).toBeInstanceOf(RequestTimeoutError)
    expect((err as Error).name).toBe('TimeoutError')
  })

  it('正常返回时原样交回响应，之后不会再被取消', async () => {
    vi.useFakeTimers()
    const response = new Response('[]')
    let signal: AbortSignal | undefined
    globalThis.fetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      signal = init?.signal ?? undefined
      return response
    }) as typeof fetch

    await expect(createTimedFetch()('https://x/a')).resolves.toBe(response)
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS * 2)
    expect(signal?.aborted).toBe(false)
  })

  it('调用方自己取消时照常取消，不算超时', async () => {
    globalThis.fetch = hangingFetch as typeof fetch
    const outer = new AbortController()
    const request = createTimedFetch()('https://x/a', { signal: outer.signal })
    outer.abort()
    await expect(request).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('网络错误提示', () => {
  it('超时、断网、其他网络错误各有说法', () => {
    const network = { kind: 'network', message: 'request failed' }
    expect(toFriendlyMessage({ ...network, cause: new RequestTimeoutError(20_000) }, 'x')).toBe(
      '网络太慢，一直没有回应，请稍后重试'
    )
    expect(toFriendlyMessage(network, 'x')).toBe('网络连接失败，请检查网络后重试')

    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    expect(toFriendlyMessage(network, 'x')).toBe('网络断开了，连上后再试')
    onLine.mockRestore()
  })
})

describe('写请求计数', () => {
  it('进行中计入，结束后（含失败）减回去', async () => {
    let finish!: () => void
    const write = trackWrite(new Promise<void>((resolve) => (finish = resolve)))
    expect(pendingWrites.value).toBe(1)
    finish()
    await write
    expect(pendingWrites.value).toBe(0)

    await expect(trackWrite(Promise.reject(new Error('boom')))).rejects.toThrow('boom')
    expect(pendingWrites.value).toBe(0)
  })
})

describe('usePending', () => {
  it('同一个 key 进行中再点被忽略，不同 key 互不阻塞', async () => {
    const { isPending, run } = usePending()
    let finishA!: () => void
    const work = vi.fn(() => new Promise<void>((resolve) => (finishA = resolve)))

    const first = run('a', work, 'complete')
    expect(await run('a', work)).toBeUndefined()
    expect(work).toHaveBeenCalledTimes(1)
    expect(isPending('a')).toBe(true)
    expect(isPending('a', 'complete')).toBe(true)
    expect(isPending('a', 'drop')).toBe(false)

    await expect(run('b', async () => 'b-done')).resolves.toBe('b-done')

    finishA()
    await first
    expect(isPending('a')).toBe(false)
  })

  it('失败后也会解除，可以再点', async () => {
    const { isPending, run } = usePending()
    await expect(run('a', () => Promise.reject(new Error('net')))).rejects.toThrow('net')
    expect(isPending('a')).toBe(false)
    await expect(run('a', async () => 1)).resolves.toBe(1)
  })
})
