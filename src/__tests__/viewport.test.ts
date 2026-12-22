// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { trackVisualViewport } from '@/utils/viewport'

class FakeViewport extends EventTarget {
  height = 800
  offsetTop = 0
  scale = 1
  change(patch: Partial<Pick<FakeViewport, 'height' | 'offsetTop' | 'scale'>>) {
    Object.assign(this, patch)
    this.dispatchEvent(new Event('resize'))
  }
}

const root = document.documentElement
const heightVar = () => root.style.getPropertyValue('--vv-height')
let viewport: FakeViewport
let stop: () => void

beforeEach(() => {
  viewport = new FakeViewport()
  Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true })
  Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })
  stop = trackVisualViewport()
})

afterEach(() => stop())

describe('trackVisualViewport', () => {
  it('键盘弹起时写入可见区域，收起后还原', () => {
    expect(heightVar()).toBe('')
    viewport.change({ height: 460, offsetTop: 30 })
    expect(heightVar()).toBe('460px')
    expect(root.style.getPropertyValue('--vv-top')).toBe('30px')
    expect(root.classList.contains('keyboard-open')).toBe(true)

    viewport.change({ height: 800, offsetTop: 0 })
    expect(heightVar()).toBe('')
    expect(root.classList.contains('keyboard-open')).toBe(false)
  })

  it('地址栏收放和双指放大不当成键盘', () => {
    viewport.change({ height: 730 })
    expect(heightVar()).toBe('')
    viewport.change({ height: 400, scale: 2 })
    expect(heightVar()).toBe('')
  })

  it('停止后不再响应', () => {
    stop()
    viewport.change({ height: 460 })
    expect(heightVar()).toBe('')
  })
})
