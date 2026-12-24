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

  it('从滚轮等内部滚动区域下拉：面板不动、不拦截滚动、不关闭；从面板空白处下拉仍可关闭', async () => {
    wrapper = mount(
      {
        components: { BaseSheet },
        template: `<BaseSheet label="带滚轮面板"><div data-sheet-drag-ignore id="inner">滚轮</div></BaseSheet>`
      },
      { attachTo: document.body }
    )
    const inner = document.getElementById('inner')!
    const moveFromInner = touch('touchmove', 560)
    inner.dispatchEvent(touch('touchstart', 400))
    inner.dispatchEvent(moveFromInner)
    await nextTick()
    expect(panel().style.transform).toBe('')
    expect(moveFromInner.defaultPrevented).toBe(false)
    inner.dispatchEvent(touch('touchend', 560))
    await nextTick()
    expect(wrapper!.findComponent(BaseSheet).emitted('close')).toBeUndefined()

    // 面板自身下拉仍然生效
    await drag(400, 560)
    expect(wrapper!.findComponent(BaseSheet).emitted('close')).toHaveLength(1)
  })

  it('时间选择器里下拉小时滚轮不拖动面板、不关闭；下拉面板标题区仍可关闭', async () => {
    wrapper = mount(DateTimePicker, {
      props: { id: 'picker-wheel', modelValue: Date.now() },
      attachTo: document.body
    })
    await wrapper.find('#picker-wheel').trigger('click')
    const wheel = panel().querySelector('#dtp-hour') as HTMLElement
    expect(wheel).toBeTruthy()

    const move = touch('touchmove', 560)
    wheel.dispatchEvent(touch('touchstart', 400))
    wheel.dispatchEvent(move)
    await nextTick()
    expect(panel().style.transform).toBe('')
    expect(move.defaultPrevented).toBe(false)
    wheel.dispatchEvent(touch('touchend', 560))
    await nextTick()
    expect(document.body.querySelector('[role="dialog"]')).toBeTruthy()

    // 抓住面板标题文字区域下拉 → 面板关闭
    const titleEl = panel().querySelector('h2, p') as HTMLElement
    titleEl.dispatchEvent(touch('touchstart', 400))
    titleEl.dispatchEvent(touch('touchmove', 560))
    titleEl.dispatchEvent(touch('touchend', 560))
    await nextTick()
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })
})

describe('弹框进场 / 退场过渡', () => {
  const realTransition = { global: { stubs: { transition: false } } }

  it('BaseSheet 关闭时先播放退场动画再移除 DOM，背景滚动立即解锁', async () => {
    wrapper = mount(BaseSheet, {
      props: { label: '过渡面板', open: true },
      attachTo: document.body,
      ...realTransition
    })
    await nextTick()
    expect(document.body.querySelector('[role="dialog"]')).toBeTruthy()
    expect(document.body.style.position).toBe('fixed')

    await wrapper.setProps({ open: false })
    // 退场期间 DOM 还在，并带上离场过渡类；背景滚动已立即解锁
    expect(document.body.querySelector('[role="dialog"]')).toBeTruthy()
    expect(document.body.querySelector('.sheet-leave-active')).toBeTruthy()
    expect(document.body.style.position).toBe('')

    await new Promise((resolve) => setTimeout(resolve, 260))
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it('BaseSheet 退场途中重新打开：不会残留或随后被误删', async () => {
    wrapper = mount(BaseSheet, {
      props: { label: '过渡面板', open: true },
      attachTo: document.body,
      ...realTransition
    })
    await wrapper.setProps({ open: false })
    await new Promise((resolve) => setTimeout(resolve, 30))
    await wrapper.setProps({ open: true })
    await new Promise((resolve) => setTimeout(resolve, 260))
    expect(document.body.querySelector('[role="dialog"]')).toBeTruthy()
    expect(document.body.style.position).toBe('fixed')
  })

  it('DateTimePicker 点取消后有过渡退场再消失', async () => {
    wrapper = mount(DateTimePicker, {
      props: { id: 'picker-transition', modelValue: Date.now() },
      attachTo: document.body,
      ...realTransition
    })
    await wrapper.find('#picker-transition').trigger('click')
    expect(document.body.querySelector('[role="dialog"]')).toBeTruthy()

    const cancelBtn = [
      ...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')
    ].find((b) => b.textContent?.trim() === '取消')
    expect(cancelBtn).toBeTruthy()
    cancelBtn!.click()
    await nextTick()
    expect(document.body.querySelector('.sheet-leave-active')).toBeTruthy()

    await new Promise((resolve) => setTimeout(resolve, 260))
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })
})
