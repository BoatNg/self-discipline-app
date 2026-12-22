// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import DateTimePicker from '@/components/ui/DateTimePicker.vue'

let wrapper: VueWrapper | null = null

const pad = (n: number) => String(n).padStart(2, '0')

const baseAt = (hour: number, minute = 0) => {
  const d = new Date()
  d.setHours(hour, minute, 0, 0)
  return d.getTime()
}

const panel = () =>
  document.body.querySelector('[role="dialog"][aria-label="选择日期时间"]') as HTMLElement | null

const pickOption = (selector: string, value: number) => {
  const el = document.body.querySelector(`${selector} [data-value="${value}"]`)
  if (!el) throw new Error(`滚轮 ${selector} 里找不到 ${value}`)
  ;(el as HTMLButtonElement).click()
}

const mountPicker = async (modelValue = baseAt(10)) => {
  wrapper = mount(DateTimePicker, {
    props: { modelValue, id: 'dtp-trigger', ariaLabel: '选择测试时间' },
    attachTo: document.body
  })
  await nextTick()
  return wrapper
}

beforeEach(() => {
  document.body.innerHTML = ''
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('DateTimePicker 自定义日期时间选择器', () => {
  it('触发器显示今天与时间摘要；点击打开日历时间面板', async () => {
    await mountPicker(baseAt(10, 30))
    const trigger = wrapper!.find('#dtp-trigger')
    expect(trigger.text()).toContain('今天 10:30')
    expect(trigger.attributes('aria-expanded')).toBe('false')

    await trigger.trigger('click')
    expect(panel()).not.toBeNull()
    expect(panel()!.getAttribute('aria-label')).toBe('选择日期时间')
    expect(panel()!.textContent).toContain('今天 ')
    expect(trigger.attributes('aria-expanded')).toBe('true')
  })

  it('快捷日期 / 月历 / 时分选择后点确定，发出对应时间戳', async () => {
    await mountPicker(baseAt(10, 30))
    await wrapper!.find('#dtp-trigger').trigger('click')

    // 快捷「明天」保留当前时间
    const tomorrowBtn = Array.from(panel()!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '明天'
    ) as HTMLButtonElement
    expect(tomorrowBtn).toBeTruthy()
    tomorrowBtn.click()
    await nextTick()
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(10, 30, 0, 0)
    expect(panel()!.textContent).toContain('明天 ')

    // 月历选 15 号
    const targetDay = new Date(tomorrow.getFullYear(), tomorrow.getMonth(), 15)
    const cell = panel()!.querySelector(
      `[data-date="${targetDay.getFullYear()}-${pad(targetDay.getMonth() + 1)}-15"]`
    ) as HTMLButtonElement | null
    if (!cell) throw new Error('日历里找不到 15 号')
    cell.click()
    await nextTick()
    expect(cell.getAttribute('aria-pressed')).toBe('true')

    // 选 18:45
    pickOption('#dtp-hour', 18)
    await nextTick()
    pickOption('#dtp-minute', 45)
    await nextTick()
    expect(panel()!.textContent).toContain('18:45')

    const confirm = Array.from(panel()!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '确定'
    ) as HTMLButtonElement
    confirm.click()
    await flushPromises()
    await nextTick()

    expect(panel()).toBeNull()
    const expected = new Date(
      targetDay.getFullYear(),
      targetDay.getMonth(),
      15,
      18,
      45,
      0,
      0
    ).getTime()
    expect(wrapper!.emitted('update:modelValue')?.[0]).toEqual([expected])
  })

  it('切到上个月 / 下个月并选择跨月日期；取消与 Esc 不发事件', async () => {
    const base = baseAt(9)
    await mountPicker(base)
    await wrapper!.find('#dtp-trigger').trigger('click')

    const nextMonth = new Date(base)
    nextMonth.setDate(1)
    nextMonth.setMonth(nextMonth.getMonth() + 1)
    const nextNav = panel()!.querySelector('button[aria-label="下个月"]') as HTMLButtonElement
    nextNav.click()
    await nextTick()
    expect(Number(panel()!.dataset.month)).toBe(nextMonth.getMonth() + 1)

    const cell = panel()!.querySelector(
      `[data-date="${nextMonth.getFullYear()}-${pad(nextMonth.getMonth() + 1)}-01"]`
    ) as HTMLButtonElement | null
    expect(cell).not.toBeNull()
    cell!.click()
    await nextTick()
    expect(panel()!.textContent).toContain(`${nextMonth.getMonth() + 1}月1日`)

    const cancel = Array.from(panel()!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '取消'
    ) as HTMLButtonElement
    cancel.click()
    await nextTick()
    expect(panel()).toBeNull()
    expect(wrapper!.emitted('update:modelValue')).toBeUndefined()

    await wrapper!.find('#dtp-trigger').trigger('click')
    expect(panel()).not.toBeNull()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(panel()).toBeNull()
    expect(wrapper!.emitted('update:modelValue')).toBeUndefined()
  })

  it('日期变化后触发器摘要随 props 更新；包含非 5 分钟倍数的分钟选项', async () => {
    await mountPicker(baseAt(8, 7))
    expect(wrapper!.find('#dtp-trigger').text()).toContain('今天 08:07')

    await wrapper!.find('#dtp-trigger').trigger('click')
    const minutes = Array.from(
      document.body.querySelectorAll<HTMLElement>('#dtp-minute [role="option"]')
    ).map((o) => Number(o.dataset.value))
    expect(minutes).toContain(7)
    expect(minutes).toContain(55)

    await wrapper!.setProps({ modelValue: baseAt(21, 0) })
    await nextTick()
    expect(wrapper!.find('#dtp-trigger').text()).toContain('今天 21:00')
  })

  it('滑动滚轮停下后选中中间一项；方向键逐项移动', async () => {
    vi.useFakeTimers()
    try {
      await mountPicker(baseAt(10, 0))
      await wrapper!.find('#dtp-trigger').trigger('click')
      const wheel = document.body.querySelector('#dtp-hour') as HTMLElement
      expect(wheel.scrollTop).toBe(440)

      wheel.scrollTop = 44 * 15 + 10
      wheel.dispatchEvent(new Event('scroll'))
      vi.advanceTimersByTime(100)
      await nextTick()
      expect(panel()!.textContent).toContain('今天 15:00')

      wheel.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
      await nextTick()
      expect(panel()!.textContent).toContain('今天 16:00')
    } finally {
      vi.useRealTimers()
    }
  })

  it('只选日期时不显示时刻，结果取当天 0 点', async () => {
    wrapper = mount(DateTimePicker, {
      props: { modelValue: baseAt(10, 30), id: 'dtp-trigger', dateOnly: true },
      attachTo: document.body
    })
    expect(wrapper.find('#dtp-trigger').text()).toBe('今天')
    await wrapper.find('#dtp-trigger').trigger('click')
    expect(document.body.querySelector('#dtp-hour')).toBeNull()
    const confirm = Array.from(panel()!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '确定'
    ) as HTMLButtonElement
    confirm.click()
    await nextTick()
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([baseAt(0)])
  })
})
