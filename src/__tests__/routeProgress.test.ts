// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import RouteProgress from '@/components/RouteProgress.vue'

const Stub = { template: '<div />' }
let router: Router
let wrapper: VueWrapper
let settle: { resolve: (c: unknown) => void; reject: (e: Error) => void }

beforeEach(async () => {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: Stub },
      { path: '/fast', component: Stub },
      {
        path: '/slow',
        component: () => new Promise<any>((resolve, reject) => (settle = { resolve, reject }))
      }
    ]
  })
  await router.push('/')
  vi.useFakeTimers()
  wrapper = mount(RouteProgress, { global: { plugins: [router] } })
})

afterEach(() => {
  wrapper.unmount()
  vi.useRealTimers()
})

const shown = () => wrapper.find('[role="status"]').exists()

describe('切换页面的水线', () => {
  it('很快打开的页面不显示', async () => {
    await router.push('/fast')
    await vi.advanceTimersByTimeAsync(1000)
    expect(shown()).toBe(false)
  })

  it('加载慢时显示，打开后消失', async () => {
    const nav = router.push('/slow')
    await vi.advanceTimersByTimeAsync(200)
    expect(shown()).toBe(true)
    settle.resolve(Stub)
    await nav
    await flushPromises()
    expect(shown()).toBe(false)
  })

  it('页面下载失败：水线消失并提示', async () => {
    const onError = vi.fn()
    window.addEventListener('app-error', onError)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const nav = router.push('/slow').catch(() => {})
    await vi.advanceTimersByTimeAsync(200)
    settle.reject(new Error('chunk'))
    await nav
    await flushPromises()
    expect(shown()).toBe(false)
    expect((onError.mock.calls[0][0] as CustomEvent).detail).toContain('页面没加载出来')
    window.removeEventListener('app-error', onError)
  })
})
