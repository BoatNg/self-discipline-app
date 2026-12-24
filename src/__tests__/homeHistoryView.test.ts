// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type DOMWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

vi.mock('@/utils/cloud', () => ({ cloud: {}, toFriendlyMessage: () => '' }))

import HomeView from '@/views/HomeView.vue'
import HistoryOverviewView from '@/views/HistoryOverviewView.vue'
import { useItemStore } from '@/stores/useItemStore'
import { useUrgeStore } from '@/stores/useUrgeStore'
import type { Item, Task } from '@/types'

const DAY = 24 * 60 * 60 * 1000
let pinia: Pinia

const Stub = { template: '<div />' }
const mountView = (component: any) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:all(.*)*', component: Stub }]
  })
  return mount(component, { global: { plugins: [pinia, router] } })
}

/** jsdom 没有 Touch 构造器，手搓一个够用的触摸事件 */
const swipe = async (el: DOMWrapper<Element>, dx: number, dy = 0) => {
  const make = (type: string, clientX: number, clientY: number) => {
    const event = new Event(type, { bubbles: true }) as Event & {
      touches: { clientX: number; clientY: number }[]
      changedTouches: { clientX: number; clientY: number }[]
    }
    const point = [{ clientX, clientY }]
    event.touches = type === 'touchend' ? [] : point
    event.changedTouches = point
    return event
  }
  el.element.dispatchEvent(make('touchstart', 200, 300))
  el.element.dispatchEvent(make('touchend', 200 + dx, 300 + dy))
  await nextTick()
}

const midnight = (offset: number) => {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset).getTime()
}

const task = (patch: Partial<Task>): Task => ({
  id: '1',
  name: '读书',
  type: 'DO_WANT',
  isEnabled: true,
  startDate: midnight(-3),
  endDate: midnight(10),
  periodType: 'DAILY',
  ...patch
})

const item = (patch: Partial<Item>): Item => ({
  id: 'i',
  content: '交报告',
  status: 'actionable',
  projectId: null,
  scheduledAt: midnight(0) + DAY / 2,
  isHardTime: false,
  waitingFor: null,
  followUpAt: null,
  createdAt: 1,
  completedAt: null,
  ...patch
})

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
})

describe('首页', () => {
  it('没有任务时给出插画空状态和新建入口', () => {
    const wrapper = mountView(HomeView)
    expect(wrapper.text()).toContain('还没有任务')
    expect(wrapper.text()).toContain('今天还没有冲动')
    // 插画是装饰，对读屏隐藏
    expect(wrapper.find('svg[aria-hidden="true"]').exists()).toBe(true)
    expect(wrapper.findAll('button').some((b) => b.text() === '新建任务')).toBe(true)
  })

  it('按类型给出打卡 / 干预按钮，未开始的任务没有操作', () => {
    useUrgeStore().tasks = [
      task({}),
      task({ id: '2', name: '不刷手机', type: 'DONT_WANT' }),
      task({ id: '3', name: '跑步', startDate: midnight(2) })
    ]
    const wrapper = mountView(HomeView)
    expect(wrapper.find('[aria-label="打卡：读书"]').exists()).toBe(true)
    expect(wrapper.find('[aria-label="干预：不刷手机"]').exists()).toBe(true)
    expect(wrapper.find('[aria-label$="：跑步"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('未开始')
  })

  it('今天已打卡时圆圈变为完成状态', () => {
    const store = useUrgeStore()
    const d = new Date()
    store.tasks = [task({})]
    store.checkInRecords = [
      {
        id: 'c',
        taskId: '1',
        timestamp: Date.now(),
        isCompleted: true,
        dateKey: `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
      }
    ]
    expect(mountView(HomeView).find('[aria-label="已打卡：读书"]').classes()).toContain('is-done')
  })
})

describe('首页今日事项', () => {
  it('只列今天和逾期（含到期委派），排在我的任务之前', () => {
    useItemStore().items = [
      item({ id: '1', content: '今天的事' }),
      item({ id: '2', content: '逾期的事', scheduledAt: midnight(-2) + DAY / 2 }),
      item({
        id: '3',
        content: '逾期的委派',
        status: 'waiting',
        scheduledAt: null,
        waitingFor: '张三',
        followUpAt: midnight(-1) + DAY / 2
      }),
      item({ id: '4', content: '明天的事', scheduledAt: midnight(1) + DAY / 2 }),
      item({ id: '5', content: '收件箱的事', status: 'inbox', scheduledAt: null }),
      item({ id: '6', content: '做完的事', status: 'done', completedAt: Date.now() })
    ]
    const wrapper = mountView(HomeView)
    expect(
      wrapper.findAll('button[aria-label^="完成："]').map((b) => b.attributes('aria-label'))
    ).toEqual(['完成：今天的事', '完成：逾期的事', '完成：逾期的委派'])
    expect(wrapper.text()).toContain('逾期 2 天')
    expect(wrapper.text().indexOf('今日事项')).toBeLessThan(wrapper.text().indexOf('我的任务'))
    wrapper.unmount()
  })

  it('没有事项时显示没有安排，不出现逾期分组', () => {
    const wrapper = mountView(HomeView)
    expect(wrapper.text()).toContain('没有安排')
    expect(wrapper.text()).not.toContain('逾期')
    expect(wrapper.find('a[href="/items"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('历史遗留的项目追问不在打开首页时弹出', () => {
    useItemStore().projects = [
      {
        id: 'p',
        title: '换房',
        outcome: '拿到房产证',
        stalledSince: null,
        createdAt: 1,
        completedAt: null,
        archived: false
      }
    ]
    expect(useItemStore().pendingFollowUpProjects).toHaveLength(1)
    const wrapper = mountView(HomeView)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    wrapper.unmount()
  })
})

describe('记录页月历', () => {
  it('默认选中今天，任务和事项列在一起', () => {
    useUrgeStore().tasks = [task({})]
    useItemStore().items = [
      {
        id: 'i',
        content: '交报告',
        status: 'actionable',
        projectId: null,
        scheduledAt: midnight(0) + DAY / 2,
        isHardTime: false,
        waitingFor: null,
        followUpAt: null,
        createdAt: 1,
        completedAt: null
      }
    ]
    const wrapper = mountView(HistoryOverviewView)
    expect(wrapper.find('[aria-pressed="true"]').attributes('aria-current')).toBe('date')
    expect(wrapper.findAll('li').map((li) => li.find('p').text())).toEqual(['读书', '交报告'])
  })

  it('翻月后选中该月 1 号，点「今天」回到当天', async () => {
    const wrapper = mountView(HistoryOverviewView)
    await wrapper.find('[aria-label="上个月"]').trigger('click')
    expect(wrapper.find('[aria-pressed="true"]').text()).toBe('1')
    expect(wrapper.text()).toContain('这天没有安排')

    await wrapper
      .findAll('button')
      .find((b) => b.text() === '今天')!
      .trigger('click')
    expect(wrapper.find('[aria-pressed="true"]').attributes('aria-current')).toBe('date')
  })

  it('点击某天切换下方列表', async () => {
    const wrapper = mountView(HistoryOverviewView)
    const other = wrapper.findAll('.day').find((d) => d.attributes('aria-pressed') === 'false')!
    await other.trigger('click')
    expect(other.attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('h2').text()).toContain(`${other.text()}日`)
  })
  it('任务和事项分成两组，事项排在任务后面', () => {
    useUrgeStore().tasks = [task({})]
    useItemStore().items = [
      {
        id: 'i',
        content: '交报告',
        status: 'actionable',
        projectId: null,
        scheduledAt: midnight(0) + DAY / 2,
        isHardTime: false,
        waitingFor: null,
        followUpAt: null,
        createdAt: 1,
        completedAt: null
      }
    ]
    const wrapper = mountView(HistoryOverviewView)
    expect(wrapper.findAll('h3').map((el) => el.text())).toEqual(['任务', '事项'])
    const text = wrapper.text()
    expect(text.indexOf('读书')).toBeLessThan(text.indexOf('交报告'))
  })

  it('某天没有安排时显示空状态，今天另给一句', async () => {
    const wrapper = mountView(HistoryOverviewView)
    expect(wrapper.text()).toContain('今天还没有安排')
    expect(wrapper.findAll('h3')).toHaveLength(0)

    await wrapper.find('[aria-label="上个月"]').trigger('click')
    expect(wrapper.text()).toContain('这天没有安排')
  })

  it('事项标出已完成 / 待完成，并提供行内删除入口', () => {
    useItemStore().items = [
      {
        id: 'i-done',
        content: '搞卫生',
        status: 'done',
        projectId: null,
        scheduledAt: midnight(0) + 1000,
        isHardTime: false,
        waitingFor: null,
        followUpAt: null,
        createdAt: 1,
        completedAt: midnight(0) + DAY / 2
      },
      {
        id: 'i-open',
        content: '交报告',
        status: 'actionable',
        projectId: null,
        scheduledAt: midnight(0) + DAY / 2 + 1000,
        isHardTime: false,
        waitingFor: null,
        followUpAt: null,
        createdAt: 1,
        completedAt: null
      }
    ]
    const wrapper = mountView(HistoryOverviewView)
    const text = wrapper.text()
    expect(text).toContain('搞卫生')
    expect(text).toContain('已完成')
    expect(text).toContain('交报告')
    expect(text).toContain('待完成')
    expect(wrapper.find('button[aria-label="取消完成：搞卫生"]').exists()).toBe(true)
    expect(wrapper.find('button[aria-label="取消完成：交报告"]').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="删除事项：搞卫生"]').exists()).toBe(true)
    expect(wrapper.find('button[aria-label="删除事项：交报告"]').exists()).toBe(true)
  })

  it('过去日期的事项不允许取消完成；今天的事项仍可取消完成', async () => {
    useItemStore().items = [
      {
        id: 'i-yesterday',
        content: '做中午饭',
        status: 'done',
        projectId: null,
        scheduledAt: midnight(-1) + 8 * 3600_000,
        isHardTime: false,
        waitingFor: null,
        followUpAt: null,
        createdAt: 1,
        completedAt: midnight(-1) + 12 * 3600_000
      },
      {
        id: 'i-today',
        content: '今天已完成的事',
        status: 'done',
        projectId: null,
        scheduledAt: midnight(0) + 3600_000,
        isHardTime: false,
        waitingFor: null,
        followUpAt: null,
        createdAt: 1,
        completedAt: midnight(0) + 3600_000
      }
    ]
    const wrapper = mountView(HistoryOverviewView)
    // 默认今天：可以看到取消完成
    expect(wrapper.find('button[aria-label="取消完成：今天已完成的事"]').exists()).toBe(true)

    const selectDate = async (ts: number) => {
      const target = new Date(ts)
      const now = new Date()
      if (
        target.getMonth() !== now.getMonth() ||
        target.getFullYear() !== now.getFullYear()
      ) {
        await wrapper.find('[aria-label="上个月"]').trigger('click')
      }
      const dayBtn = wrapper
        .findAll('button.day')
        .find((b) => b.text() === String(target.getDate()))
      expect(dayBtn).toBeTruthy()
      await dayBtn!.trigger('click')
    }

    await selectDate(midnight(-1) + 12 * 3600_000)
    expect(wrapper.text()).toContain('做中午饭')
    expect(wrapper.text()).toContain('已完成')
    expect(wrapper.find('button[aria-label="取消完成：做中午饭"]').exists()).toBe(false)
    // 删除入口不受限制
    expect(wrapper.find('button[aria-label="删除事项：做中午饭"]').exists()).toBe(true)

    await selectDate(midnight(0) + 3600_000)
    expect(wrapper.find('button[aria-label="取消完成：今天已完成的事"]').exists()).toBe(true)
  })

  it('打卡类任务当天有成功打卡时显示取消打卡入口；克类任务没有', () => {
    const now = new Date()
    const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`
    const store = useUrgeStore()
    store.tasks = [
      task({ id: '1', name: '读书', type: 'DO_WANT' }),
      task({ id: '2', name: '不刷手机', type: 'DONT_WANT' })
    ]
    store.checkInRecords = [
      { id: 'c1', taskId: '1', timestamp: Date.now(), isCompleted: true, dateKey }
    ]
    const wrapper = mountView(HistoryOverviewView)
    expect(wrapper.text()).toContain('已完成')
    expect(wrapper.find('button[aria-label="取消打卡：读书"]').exists()).toBe(true)
    expect(wrapper.find('button[aria-label="取消打卡：不刷手机"]').exists()).toBe(false)
  })
  it('左右滑动翻月，竖向滑动不翻', async () => {
    const wrapper = mountView(HistoryOverviewView)
    const grid = wrapper.find('.day').element.parentElement!
    const gridWrapper = wrapper.findAll('div').find((d) => d.element === grid)!
    const month = () => wrapper.find('h1').text()
    const thisMonth = month()

    await swipe(gridWrapper, -120)
    const next = month()
    expect(next).not.toBe(thisMonth)

    await swipe(gridWrapper, 120)
    expect(month()).toBe(thisMonth)

    // 纵向为主的滑动交给页面滚动
    await swipe(gridWrapper, -60, 90)
    expect(month()).toBe(thisMonth)
  })

  it('翻月的滑动不会顺手选中某一天', async () => {
    const wrapper = mountView(HistoryOverviewView)
    const grid = wrapper.find('.day').element.parentElement!
    const gridWrapper = wrapper.findAll('div').find((d) => d.element === grid)!
    const day = wrapper.findAll('.day').find((d) => d.attributes('aria-pressed') === 'false')!

    await swipe(gridWrapper, -120)
    await day.trigger('click')
    expect(day.attributes('aria-pressed')).toBe('false')
  })
})
