// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import EmptyState from '@/components/ui/EmptyState.vue'

describe('EmptyState 空状态插画', () => {
  it('按 art 渲染对应插画，默认 calm，装饰图对读屏隐藏', () => {
    const calm = mount(EmptyState, { props: { title: '空' } })
    const img = calm.find('img')
    expect(img.exists()).toBe(true)
    expect(img.attributes('aria-hidden')).toBe('true')
    expect(img.attributes('alt')).toBe('')
    expect(img.attributes('src')).toContain('empty-calm')

    const seed = mount(EmptyState, { props: { art: 'seed', title: '开始' } })
    expect(seed.find('img').attributes('src')).toContain('empty-seed')

    const clear = mount(EmptyState, { props: { art: 'clear', title: '清空' } })
    expect(clear.find('img').attributes('src')).toContain('empty-clear')

    const dream = mount(EmptyState, { props: { art: 'dream', title: '以后再说' } })
    expect(dream.find('img').attributes('src')).toContain('empty-dream')
  })

  it('显示标题、提示与操作插槽', () => {
    const wrapper = mount(EmptyState, {
      props: { title: '还没有任务', hint: '先写下一个' },
      slots: { default: '<button>新建任务</button>' }
    })
    expect(wrapper.text()).toContain('还没有任务')
    expect(wrapper.text()).toContain('先写下一个')
    expect(wrapper.find('button').text()).toBe('新建任务')
  })
})
