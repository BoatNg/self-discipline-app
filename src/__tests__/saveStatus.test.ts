// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import SaveStatus from '@/components/SaveStatus.vue'
import { trackWrite } from '@/utils/netActivity'

let wrapper: VueWrapper

/** 一次可以手动结束的写请求 */
const startWrite = () => {
  let finish!: () => void
  const done = trackWrite(new Promise<void>((resolve) => (finish = resolve)))
  return async () => {
    finish()
    await done
  }
}

const text = () => wrapper.find('[role="status"]').exists() && wrapper.text()

beforeEach(() => {
  vi.useFakeTimers()
  wrapper = mount(SaveStatus)
})

afterEach(() => {
  wrapper.unmount()
  vi.useRealTimers()
})

describe('全局保存提示', () => {
  it('很快存好的不打扰', async () => {
    const finish = startWrite()
    await vi.advanceTimersByTimeAsync(500)
    await finish()
    await vi.advanceTimersByTimeAsync(1000)
    expect(text()).toBe(false)
  })

  it('稍慢显示保存中，再慢说清楚网络慢，存好后消失', async () => {
    const finish = startWrite()
    await vi.advanceTimersByTimeAsync(600)
    expect(text()).toBe('保存中')

    await vi.advanceTimersByTimeAsync(5400)
    expect(text()).toBe('网络有点慢，还在保存')
    expect(wrapper.find('.is-slow').exists()).toBe(true)

    await finish()
    await vi.advanceTimersByTimeAsync(300)
    expect(text()).toBe(false)
  })

  it('多步保存中间短暂归零时不闪', async () => {
    const first = startWrite()
    await vi.advanceTimersByTimeAsync(700)
    await first()
    const second = startWrite()
    await vi.advanceTimersByTimeAsync(100)
    expect(text()).toBe('保存中')
    await second()
    await vi.advanceTimersByTimeAsync(300)
    expect(text()).toBe(false)
  })
})
