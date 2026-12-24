// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import BaseSheet from '@/components/ui/BaseSheet.vue'
import DateTimePicker from '@/components/ui/DateTimePicker.vue'
import { lockBodyScroll, unlockBodyScroll } from '@/composables/useBottomSheet'

let wrapper: VueWrapper | null = null

/** jsdom 没有 Touch 构造器，手搓一个够用的触摸事件 */
const touch = (type: string, clientY: number) => {
  const event = new Event(type, { bubbles: true, cancelable: true }) as Event & {
    touches: { clientY: number }[]
    changedTouches: { clientY: number }[]
  }
  event.touches = type === 'touchend' ? [] : [{ clientY }]
  event.changedTouches = [{ clientY }]
  return event
}

const panel = () => document.body.querySelector('[role="dialog"]') as HTMLElement

const drag = async (from: number, to: number) => {
  panel().dispatchEvent(touch('touchstart', from))
  panel().dispatchEvent(touch('touchmove', to))
  await nextTick()
  panel().dispatchEvent(touch('touchend', to))
  await nextTick()
}

const mountSheet = (props: Record<string, unknown> = {}) => {
  wrapper = mount(BaseSheet, { props: { label: '测试面板', ...props }, attachTo: document.body })
  return wrapper
}

beforeEach(() => {
  document.body.innerHTML = ''
  Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('锁背景滚动', () => {
  it('面板打开时固定 body，关闭后还原', () => {
    mountSheet()
    expect(document.body.style.position).toBe('fixed')
    expect(document.body.style.overflow).toBe('hidden')

    wrapper!.unmount()
    wrapper = null
    expect(document.body.style.position).toBe('')
    expect(document.body.style.overflow).toBe('')
  })

  it('面板套面板时，等最里层也关掉才解锁', () => {
    window.scrollTo = vi.fn()
    Object.defineProperty(window, 'scrollY', { value: 240, configurable: true })
    lockBodyScroll()
    lockBodyScroll()
    expect(document.body.style.top).toBe('-240px')

    unlockBodyScroll()
    expect(document.body.style.position).toBe('fixed')

    unlockBodyScroll()
    expect(document.body.style.position).toBe('')
    // 还原时回到原来的滚动位置
    expect(window.scrollTo).toHaveBeenCalledWith(0, 240)
  })
})

describe('时间选择器只在面板打开时锁滚动', () => {
  const mountPicker = () => {
    wrapper = mount(DateTimePicker, {
      props: { id: 'picker', modelValue: Date.now() },
      attachTo: document.body
    })
    return wrapper
  }

  it('放在页面里不锁，打开面板才锁，关掉就解锁', async () => {
    mountPicker()
    expect(document.body.style.position).toBe('')

    await wrapper!.find('#picker').trigger('click')
    expect(document.body.style.position).toBe('fixed')

    ;(panel().querySelector('[aria-label="关闭"]') as HTMLElement).click()
    await nextTick()
    expect(document.body.style.position).toBe('')
  })

  it('面板开着时组件被卸载，也会解锁', async () => {
    mountPicker()
    await wrapper!.find('#picker').trigger('click')
    wrapper!.unmount()
    wrapper = null
    expect(document.body.style.position).toBe('')
  })

  it('在底部面板里开关时间选择，外层面板的锁不受影响', async () => {
    lockBodyScroll()
    mountPicker()
    await wrapper!.find('#picker').trigger('click')
    wrapper!.unmount()
    wrapper = null
    expect(document.body.style.position).toBe('fixed')
    unlockBodyScroll()
    expect(document.body.style.position).toBe('')
  })
})

describe('下滑关闭面板', () => {
  it('拖过阈值关闭，没拖够就弹回去', async () => {
    mountSheet()
    await drag(400, 440)
    expect(wrapper!.emitted('close')).toBeUndefined()
    expect(panel().getAttribute('style')).toBeNull()

    await drag(400, 560)
    expect(wrapper!.emitted('close')).toHaveLength(1)
  })

  it('拖动过程中面板跟着手指走', async () => {
    mountSheet()
    panel().dispatchEvent(touch('touchstart', 400))
    panel().dispatchEvent(touch('touchmove', 470))
    await nextTick()
    expect(panel().style.transform).toBe('translateY(70px)')

    // 往上拖不动
    panel().dispatchEvent(touch('touchmove', 360))
    await nextTick()
    expect(panel().style.transform).toBe('')
  })

  it('内容已经往下滚过时，手势留给滚动', async () => {
    mountSheet()
    Object.defineProperty(panel(), 'scrollTop', { value: 50, configurable: true })
    await drag(400, 560)
    expect(wrapper!.emitted('close')).toBeUndefined()
  })

  it('不可关闭的面板拖不走', async () => {
    mountSheet({ closable: false })
    expect(document.body.querySelector('[aria-label="关闭"]')).toBeNull()
    await drag(400, 560)
    expect(wrapper!.emitted('close')).toBeUndefined()
  })
})
