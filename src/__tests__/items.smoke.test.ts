// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createFakeAuth, createFakeDb, type FakeAuth, type FakeDb } from './fakeCloud'

const h = vi.hoisted(() => ({ db: null as any, auth: null as any }))

vi.mock('@/utils/cloud', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/cloud')>()
  return {
    ...actual,
    cloud: {
      get database() {
        return h.db
      },
      get auth() {
        return h.auth
      }
    }
  }
})

import App from '@/App.vue'
import router from '@/router'
import { useItemStore } from '@/stores/useItemStore'

let db: FakeDb
let auth: FakeAuth
let pinia: Pinia
let wrapper: VueWrapper | null = null

const WAIT = { timeout: 4000 }
const DAY = 24 * 60 * 60 * 1000

const pad = (n: number) => String(n).padStart(2, '0')

const startOfToday = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

const todayAt = (hour: number, minute = 0) => {
  const d = new Date()
  d.setHours(hour, minute, 0, 0)
  return d.getTime()
}

const tomorrowAt = (hour: number, minute = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(hour, minute, 0, 0)
  return d.getTime()
}

const yesterdayAt = (hour: number, minute = 0) => {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  d.setHours(hour, minute, 0, 0)
  return d.getTime()
}

const waitText = (text: string) =>
  vi.waitFor(() => {
    expect(wrapper?.text() ?? '').toContain(text)
  }, WAIT)

const waitBodyText = (text: string) =>
  vi.waitFor(() => {
    expect(document.body.textContent ?? '').toContain(text)
  }, WAIT)

const waitPath = (path: string) =>
  vi.waitFor(() => {
    expect(router.currentRoute.value.path).toBe(path)
  }, WAIT)

const waitGone = (selector: string) =>
  vi.waitFor(() => {
    expect(document.querySelector(selector)).toBeNull()
  }, WAIT)

const waitPresent = (selector: string) =>
  vi.waitFor(() => {
    expect(document.querySelector(selector)).not.toBeNull()
  }, WAIT)

const findButton = (matcher: string | RegExp) => {
  const buttons = wrapper?.findAll('button') ?? []
  const found = buttons.find((btn) => {
    const text = btn.text().trim()
    return typeof matcher === 'string' ? text.includes(matcher) : matcher.test(text)
  })
  if (!found) {
    throw new Error(
      `找不到按钮 ${String(matcher)}；当前按钮：${buttons.map((b) => b.text().trim()).join(' | ')}`
    )
  }
  return found
}

const bodyButtons = () => Array.from(document.body.querySelectorAll('button'))

const findBodyButton = (matcher: string | RegExp) => {
  const buttons = bodyButtons()
  const found = buttons.find((btn) => {
    const text = btn.textContent?.trim() ?? ''
    return typeof matcher === 'string' ? text.includes(matcher) : matcher.test(text)
  })
  if (!found) {
    throw new Error(
      `找不到浮层按钮 ${String(matcher)}；当前按钮：${buttons.map((b) => b.textContent?.trim()).join(' | ')}`
    )
  }
  return found
}

const clickBodyButton = async (matcher: string | RegExp) => {
  const button = findBodyButton(matcher)
  if (button.disabled) throw new Error(`浮层按钮 ${String(matcher)} 处于禁用状态`)
  button.click()
  await flushPromises()
  await nextTick()
}

const setBodyInput = async (selector: string, value: string) => {
  const el = document.body.querySelector(selector) as HTMLInputElement | null
  if (!el) throw new Error(`找不到浮层输入框 ${selector}`)
  el.value = value
  el.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
}

const pressEnterOnBodyInput = async (selector: string) => {
  const el = document.body.querySelector(selector) as HTMLInputElement | null
  if (!el) throw new Error(`找不到浮层输入框 ${selector}`)
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  await flushPromises()
  await nextTick()
}

/** 通过自定义日期时间选择器选目标时间并确认 */
const pickDateTime = async (triggerSelector: string, targetTs: number, inBody = false) => {
  if (inBody) {
    const el = document.body.querySelector(triggerSelector) as HTMLButtonElement | null
    if (!el) throw new Error(`找不到时间选择按钮 ${triggerSelector}`)
    el.click()
  } else {
    const el = wrapper!.find(triggerSelector)
    if (!el.exists()) throw new Error(`找不到时间选择按钮 ${triggerSelector}`)
    await el.trigger('click')
  }
  await waitPresent('[role="dialog"][aria-label="选择日期时间"]')

  const target = new Date(targetTs)
  const targetKey = `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`
  const targetMonthIndex = target.getFullYear() * 12 + target.getMonth()

  for (let step = 0; step < 24; step++) {
    const panel = document.body.querySelector(
      '[role="dialog"][aria-label="选择日期时间"]'
    ) as HTMLElement | null
    if (!panel) throw new Error('时间选择面板意外关闭')
    const viewIndex = Number(panel.dataset.year) * 12 + (Number(panel.dataset.month) - 1)
    if (viewIndex === targetMonthIndex) break
    const navLabel = viewIndex < targetMonthIndex ? '下个月' : '上个月'
    const navBtn = panel.querySelector(
      `button[aria-label="${navLabel}"]`
    ) as HTMLButtonElement | null
    if (!navBtn) throw new Error(`找不到月份导航按钮 ${navLabel}`)
    navBtn.click()
    await nextTick()
  }

  const cell = document.body.querySelector(`[data-date="${targetKey}"]`) as HTMLButtonElement | null
  if (!cell) throw new Error(`日历里找不到日期 ${targetKey}`)
  cell.click()
  await nextTick()
  await flushPromises()

  const pickOption = async (selector: string, value: number) => {
    const option = document.body.querySelector<HTMLButtonElement>(
      `${selector} [data-value="${value}"]`
    )
    if (!option) throw new Error(`时间滚轮 ${selector} 里找不到 ${value}`)
    option.click()
    await nextTick()
  }
  await pickOption('#dtp-hour', target.getHours())
  await pickOption('#dtp-minute', target.getMinutes())

  const confirm = Array.from(
    document.body.querySelectorAll('[role="dialog"][aria-label="选择日期时间"] button')
  ).find((b) => b.textContent?.trim() === '确定') as HTMLButtonElement | undefined
  if (!confirm) throw new Error('找不到时间选择的确定按钮')
  confirm.click()
  await flushPromises()
  await nextTick()
  await waitGone('[role="dialog"][aria-label="选择日期时间"]')
}

const mountAppSignedIn = async (initialPath = '/items') => {
  auth.session = { user: { id: 'user-1', phone: '13800138000' } }
  wrapper = mount(App, {
    global: { plugins: [pinia, router] },
    attachTo: document.body
  })
  await flushPromises()
  await router.replace(initialPath)
  await flushPromises()
  await nextTick()
  return wrapper
}

beforeEach(() => {
  localStorage.clear()
  pinia = createPinia()
  setActivePinia(pinia)
  db = createFakeDb()
  auth = createFakeAuth()
  h.db = db
  h.auth = auth
  window.scrollTo = vi.fn()
  document.body.innerHTML = ''
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('事项冒烟：捕获浮层 → 收件箱列表 → 日程一屏可读', () => {
  it('连续捕获进收件箱，逐条处理后按日期落进日程', async () => {
    await mountAppSignedIn('/items')
    await waitText('日程')

    // 四个 tab：首页 / 事项 / 记录 / 设置
    const nav = wrapper!.find('nav')
    expect(nav.text()).toContain('首页')
    expect(nav.text()).toContain('事项')
    expect(nav.text()).toContain('记录')
    expect(nav.text()).toContain('设置')

    // 1. 全局 + 打开捕获浮层，连续录入两条
    await wrapper!.find('button[aria-label="快速捕捉"]').trigger('click')
    await waitPresent('[role="dialog"][aria-label="快速捕捉"]')

    const captureInput = document.body.querySelector('#capture-input') as HTMLInputElement
    expect(document.activeElement).toBe(captureInput)
    // 捕获浮层去掉「加入」按钮：输入框回车直接保存
    expect(bodyButtons().some((b) => b.textContent?.trim() === '加入')).toBe(false)

    await setBodyInput('#capture-input', '  买猫粮  ')
    await pressEnterOnBodyInput('#capture-input')
    await waitBodyText('已记下，收件箱 1 条')
    expect(captureInput.value).toBe('')
    // 回车保存后不失焦、不禁用输入框（否则移动端会收起输入法，无法连续录入）
    expect(captureInput.disabled).toBe(false)
    expect(document.activeElement).toBe(captureInput)

    await setBodyInput('#capture-input', '约牙医')
    await pressEnterOnBodyInput('#capture-input')
    await waitBodyText('已记下，收件箱 2 条')
    expect(db.rows('items')).toHaveLength(2)
    expect(db.rows('items').map((r) => [r.content, r.status])).toEqual([
      ['买猫粮', 'inbox'],
      ['约牙医', 'inbox']
    ])

    // Esc 关闭浮层，收件箱横幅与导航角标出现
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await waitGone('[role="dialog"][aria-label="快速捕捉"]')
    await waitText('收件箱 2 条待处理')
    expect(wrapper!.find('nav').text()).toContain('2')

    // 2. 进入收件箱列表页：整页列出待处理条目，行内直接安排
    const inboxLink = wrapper!.findAll('a').find((a) => a.text().includes('收件箱 2 条待处理'))
    expect(inboxLink).toBeTruthy()
    await inboxLink!.trigger('click')
    await waitPath('/items/inbox')
    await waitText('逐条安排去处')
    await waitText('买猫粮')
    await waitText('约牙医')

    const rowOf = (content: string) =>
      wrapper!.findAll('li').find((li) => li.text().includes(content))!

    // 买猫粮：行内「定时间」展开面板 → 加入日程
    await rowOf('买猫粮')
      .findAll('button')
      .find((b) => b.text().trim() === '定时间')!
      .trigger('click')
    await waitText('什么时候做？')
    // 行内表单不是弹层，页面必须还能滚动
    expect(document.body.style.position).toBe('')
    const plannedAt = tomorrowAt(10, 0)
    await pickDateTime('#inbox-schedule-time', plannedAt)
    await findButton('加入日程').trigger('click')

    await vi.waitFor(() => {
      expect(db.rows('items').find((r) => r.content === '买猫粮')).toMatchObject({
        status: 'actionable',
        scheduled_at: plannedAt,
        is_hard_time: false
      })
    }, WAIT)
    await vi.waitFor(() => {
      expect(wrapper!.text()).not.toContain('买猫粮')
    }, WAIT)
    await waitText('约牙医')

    // 3. 约牙医：行内「委派」展开面板 → 记下跟进
    await rowOf('约牙医')
      .findAll('button')
      .find((b) => b.text().trim() === '委派')!
      .trigger('click')
    await waitText('交给谁，什么时候跟进？')
    const followUpAt = tomorrowAt(15, 0)
    await wrapper!.find('#inbox-waiting-for').setValue('张三')
    await pickDateTime('#inbox-followup-time', followUpAt)
    await findButton('记下跟进').trigger('click')

    await waitText('收件箱清空了')
    const delegatedRow = db.rows('items').find((r) => r.content === '约牙医')!
    expect(delegatedRow).toMatchObject({
      status: 'waiting',
      waiting_for: '张三',
      follow_up_at: followUpAt,
      scheduled_at: null
    })
    expect(useItemStore().inboxCount).toBe(0)

    // 4. 去日程：明天分组 + 项目/委派标识
    const goSchedule = wrapper!.findAll('a').find((a) => a.text().includes('去日程'))
    expect(goSchedule).toBeTruthy()
    await goSchedule!.trigger('click')
    await waitPath('/items')
    await waitText('明天 ')
    const scheduleText = wrapper!.text()
    expect(scheduleText).toContain('买猫粮')
    expect(scheduleText).toContain('等张三')
    expect(scheduleText.indexOf('买猫粮')).toBeLessThan(scheduleText.indexOf('等张三'))
    // 导航角标消失
    expect(wrapper!.find('nav').text()).not.toContain('2')
  }, 15000)

  it('收件箱列表其余操作：勾选完成 / 删除 / 以后再说 / 变成项目', async () => {
    db.seed('items', [
      {
        id: 'a',
        owner_id: 'user-1',
        content: '回一条消息',
        status: 'inbox',
        project_id: null,
        scheduled_at: null,
        is_hard_time: false,
        waiting_for: null,
        follow_up_at: null,
        created_at: 1,
        completed_at: null
      },
      {
        id: 'b',
        owner_id: 'user-1',
        content: '过期的传单',
        status: 'inbox',
        project_id: null,
        scheduled_at: null,
        is_hard_time: false,
        waiting_for: null,
        follow_up_at: null,
        created_at: 2,
        completed_at: null
      },
      {
        id: 'c',
        owner_id: 'user-1',
        content: '学潜水',
        status: 'inbox',
        project_id: null,
        scheduled_at: null,
        is_hard_time: false,
        waiting_for: null,
        follow_up_at: null,
        created_at: 3,
        completed_at: null
      },
      {
        id: 'd',
        owner_id: 'user-1',
        content: '周末再想',
        status: 'inbox',
        project_id: null,
        scheduled_at: null,
        is_hard_time: false,
        waiting_for: null,
        follow_up_at: null,
        created_at: 4,
        completed_at: null
      }
    ])

    await mountAppSignedIn('/items/inbox')
    await waitText('逐条安排去处')
    await waitText('回一条消息')

    const rowOf = (content: string) =>
      wrapper!.findAll('li').find((li) => li.text().includes(content))!

    // a：左侧勾选 = 两分钟内做完，给出完成提示并可撤销回收件箱
    await wrapper!.find('button[aria-label="完成：回一条消息"]').trigger('click')
    await vi.waitFor(() => {
      expect(db.rows('items').find((r) => r.id === 'a')).toMatchObject({ status: 'done' })
    }, WAIT)
    await waitText('已完成「回一条消息」')
    await findButton('撤销').trigger('click')
    await vi.waitFor(() => {
      expect(db.rows('items').find((r) => r.id === 'a')).toMatchObject({
        status: 'inbox',
        completed_at: null
      })
    }, WAIT)
    await waitText('回一条消息')
    await flushPromises()

    // 再点一次完成：条目消失但保留完成提示
    await wrapper!.find('button[aria-label="完成：回一条消息"]').trigger('click')
    await vi.waitFor(() => {
      expect(db.rows('items').find((r) => r.id === 'a')).toMatchObject({ status: 'done' })
    }, WAIT)
    await vi.waitFor(() => {
      expect(wrapper!.find('button[aria-label="完成：回一条消息"]').exists()).toBe(false)
    }, WAIT)
    await flushPromises()

    // b：行内删除
    await rowOf('过期的传单')
      .findAll('button')
      .find((b) => b.text().trim() === '删除')!
      .trigger('click')
    await vi.waitFor(() => {
      expect(db.rows('items').find((r) => r.id === 'b')).toMatchObject({ status: 'dropped' })
    }, WAIT)
    await vi.waitFor(() => {
      // 删除后提示里会带上事项名（可撤销），所以只看列表
      expect(wrapper!.findAll('li').some((li) => li.text().includes('过期的传单'))).toBe(false)
    }, WAIT)
    await flushPromises()

    // c：行内以后再说
    await rowOf('学潜水')
      .findAll('button')
      .find((b) => b.text().trim() === '以后再说')!
      .trigger('click')
    await vi.waitFor(() => {
      expect(db.rows('items').find((r) => r.id === 'c')).toMatchObject({
        status: 'someday',
        project_id: null
      })
    }, WAIT)
    await waitText('周末再想')
    await flushPromises()
    await nextTick()

    // d：变成项目 → 预填内容 → 创建后回到收件箱并清空
    await rowOf('周末再想')
      .findAll('button')
      .find((b) => b.text().trim() === '变成项目')!
      .trigger('click')
    await waitPath('/items/project/create')
    await waitText('做到什么算完？')
    expect((wrapper!.find('#project-title').element as HTMLInputElement).value).toBe('周末再想')
    expect((wrapper!.find('#project-next-content').element as HTMLInputElement).value).toBe(
      '周末再想'
    )
    await wrapper!.find('#project-outcome').setValue('想清楚要不要换工作')
    await pickDateTime('#project-next-time', tomorrowAt(18, 0))
    await wrapper!.find('form').trigger('submit')
    await waitPath('/items/inbox')
    await waitText('收件箱清空了')

    const converted = db.rows('items').find((r) => r.id === 'd')!
    expect(converted).toMatchObject({
      status: 'actionable',
      content: '周末再想',
      scheduled_at: tomorrowAt(18, 0)
    })
    expect(converted.project_id).toBeTruthy()
    expect(db.rows('projects').find((r) => r.id === converted.project_id)).toMatchObject({
      outcome: '想清楚要不要换工作'
    })
    expect(useItemStore().inboxCount).toBe(0)
  })
})

describe('项目冒烟：创建 → 标识 → 完成 #next 追问 → 归档', () => {
  it('从项目页创建项目，完成 #next 强制追问并走完三个出口中的前两个', async () => {
    await mountAppSignedIn('/items?view=projects')
    await waitText('还没有项目')

    await findButton('新建项目').trigger('click')
    await waitPath('/items/project/create')
    await waitText('做到什么算完？')

    // 空提交校验
    await wrapper!.find('form').trigger('submit')
    await waitText('请填写项目名称')

    await wrapper!.find('#project-title').setValue('换房')
    await wrapper!.find('#project-outcome').setValue('拿到房产证 + 公积金贷款提交')
    await wrapper!.find('#project-next-content').setValue('约中介看房')
    await pickDateTime('#project-next-time', todayAt(0, 30))
    await wrapper!.find('#project-next-hard').setValue(true)
    await wrapper!.find('form').trigger('submit')

    await waitPath('/items')
    await waitText('推进中')
    await waitText('下一步：约中介看房')

    // 有项目后，新建入口是列表末行（仅一个），仍可进入创建页
    expect(wrapper!.findAll('button').filter((b) => b.text() === '新建项目')).toHaveLength(1)
    expect(findButton('新建项目').classes()).not.toContain('btn-secondary')
    await findButton('新建项目').trigger('click')
    await waitPath('/items/project/create')
    await router.push('/items?view=projects')
    await waitText('下一步：约中介看房')

    const projectRow = db.rows('projects')[0]
    const itemRows = db.rows('items')
    expect(projectRow).toMatchObject({
      owner_id: 'user-1',
      title: '换房',
      outcome: '拿到房产证 + 公积金贷款提交',
      archived: false,
      stalled_since: null
    })
    expect(projectRow).not.toHaveProperty('next_action_id')
    expect(itemRows).toHaveLength(1)
    expect(itemRows[0]).toMatchObject({
      status: 'actionable',
      project_id: projectRow.id,
      content: '约中介看房',
      is_hard_time: true,
      scheduled_at: todayAt(0, 30)
    })

    // 进入项目详情
    const projectCard = wrapper!.findAll('button').find((b) => b.text().includes('换房'))
    expect(projectCard).toBeTruthy()
    await projectCard!.trigger('click')
    await waitPath(`/items/project/${projectRow.id}`)
    await waitText('拿到房产证 + 公积金贷款提交')
    await waitText('约中介看房')

    // 先追加第二条下一步：项目支持多个下一步事项
    await findButton('添加下一步').trigger('click')
    await wrapper!.find('#detail-next-content').setValue('拍户主照片')
    const secondAt = tomorrowAt(11, 0)
    await pickDateTime('#detail-next-time', secondAt)
    await findButton('保存下一步').trigger('click')
    await waitText('拍户主照片')
    expect(wrapper!.text()).toContain('约中介看房')
    const secondRow = db.rows('items').find((r) => r.content === '拍户主照片')!
    expect(secondRow).toMatchObject({
      status: 'actionable',
      project_id: projectRow.id,
      scheduled_at: secondAt
    })

    // 完成其中一条：项目还有下一步，不弹追问
    await wrapper!.find('button[aria-label="完成：约中介看房"]').trigger('click')
    await vi.waitFor(() => {
      expect(db.rows('items').find((r) => r.content === '约中介看房')!.status).toBe('done')
    }, WAIT)
    expect(document.querySelector('[role="dialog"][aria-label="项目下一个动作"]')).toBeNull()
    await waitText('拍户主照片')
    await flushPromises()
    await nextTick()

    // 完成最后一条下一步 → 立即弹出不可关闭的追问
    await wrapper!.find('button[aria-label="完成：拍户主照片"]').trigger('click')
    await waitPresent('[role="dialog"][aria-label="项目下一个动作"]')
    await waitBodyText('「换房」的下一个动作是什么？')
    expect(document.body.textContent).toContain('项目已完成')
    expect(document.body.textContent).toContain('暂时想不出')
    expect(findBodyButton(/^保存$/).hasAttribute('disabled')).toBe(true)
    expect(
      document.body.querySelector('[aria-label="项目下一个动作"] [aria-label="关闭"]')
    ).toBeNull()

    // Esc 不能关闭
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(document.querySelector('[role="dialog"][aria-label="项目下一个动作"]')).not.toBeNull()

    // 出口 1：填写下一个动作
    const nextAt = tomorrowAt(10, 0)
    await setBodyInput('#followup-next-content', '准备贷款资料')
    await pickDateTime('#followup-next-time', nextAt, true)
    await clickBodyButton(/^保存$/)
    await waitGone('[role="dialog"][aria-label="项目下一个动作"]')
    await waitText('准备贷款资料')

    const updatedProject = db.rows('projects')[0]
    const newItem = db.rows('items').find((r) => r.content === '准备贷款资料')!
    expect(updatedProject.stalled_since ?? null).toBeNull()
    expect(newItem).toMatchObject({
      status: 'actionable',
      project_id: projectRow.id,
      scheduled_at: nextAt
    })
    expect(db.rows('items').find((r) => r.content === '约中介看房')).toMatchObject({
      status: 'done'
    })
    expect(db.rows('items').find((r) => r.content === '拍户主照片')).toMatchObject({
      status: 'done'
    })

    // 出口 2：再次完成后选择「项目已完成」
    await wrapper!.find('button[aria-label="完成：准备贷款资料"]').trigger('click')
    await waitPresent('[role="dialog"][aria-label="项目下一个动作"]')
    await clickBodyButton(/^项目已完成$/)
    await waitGone('[role="dialog"][aria-label="项目下一个动作"]')
    await waitText('完成于')

    const completed = db.rows('projects')[0]
    expect(completed.archived).toBe(true)
    expect(completed.stalled_since).toBeNull()
    expect(typeof completed.completed_at).toBe('number')
    // 三条已完成动作保留为历史
    expect(wrapper!.text()).toContain('已完成')
    expect(wrapper!.text()).toContain('约中介看房')
    expect(wrapper!.text()).toContain('拍户主照片')
    expect(wrapper!.text()).toContain('准备贷款资料')

    // 返回项目页：归档折叠
    const backButton = wrapper!.find('[aria-label="返回"]')
    expect(backButton.exists()).toBe(true)
    await backButton.trigger('click')
    await waitPath('/items')
    await waitText('已归档')
    await findButton('已归档').trigger('click')
    await waitText('换房')
  })
})

describe('项目与日程进阶：停滞置顶/超7天提示、委派到点改期、补下一步、以后再说', () => {
  const seedProject = (id: string, title: string, overrides: Record<string, unknown> = {}) => ({
    id,
    owner_id: 'user-1',
    title,
    outcome: `${title}的完成样子`,
    stalled_since: null,
    created_at: Date.now() - 10 * DAY,
    completed_at: null,
    archived: false,
    ...overrides
  })

  const seedItem = (id: string, content: string, overrides: Record<string, unknown> = {}) => ({
    id,
    owner_id: 'user-1',
    content,
    status: 'actionable',
    project_id: null,
    scheduled_at: null,
    is_hard_time: false,
    waiting_for: null,
    follow_up_at: null,
    created_at: Date.now() - DAY,
    completed_at: null,
    ...overrides
  })

  it('停滞项目置顶并提示超 7 天；委派到点改期；停滞项目可补下一步', async () => {
    const activeFollowUp = Math.max(startOfToday(), Date.now() - 60_000)
    db.seed('projects', [
      seedProject('p-old', '老项目', { stalled_since: Date.now() - 8 * DAY - 5000 }),
      seedProject('p-new', '新项目', { stalled_since: Date.now() - 2 * DAY }),
      seedProject('p-active', '进行项目', {
        stalled_since: null
      })
    ])
    db.seed('items', [
      seedItem('i-wait', '跟进张三的材料', {
        status: 'waiting',
        project_id: 'p-active',
        waiting_for: '张三',
        follow_up_at: activeFollowUp
      }),
      seedItem('i-overdue', '交水电费', { scheduled_at: yesterdayAt(12, 0) }),
      seedItem('i-someday', '学吉他', {
        status: 'someday',
        created_at: Date.now() - 2 * DAY
      }),
      seedItem('i-someday-2', '学游泳', { status: 'someday', created_at: Date.now() - DAY }),
      seedItem('i-someday-3', '旧念头', { status: 'someday', created_at: Date.now() - 3 * DAY })
    ])

    await mountAppSignedIn('/items?view=projects')
    await waitText('停滞')
    await waitText('推进中')
    await waitText('已停滞 8 天')
    await waitText('已停滞 2 天')
    await waitText('跟进张三的材料')

    const projectText = wrapper!.text()
    expect(projectText.indexOf('老项目')).toBeGreaterThan(-1)
    expect(projectText.indexOf('老项目')).toBeLessThan(projectText.indexOf('新项目'))
    expect(projectText.indexOf('新项目')).toBeLessThan(projectText.indexOf('进行项目'))

    // 切到日程（同页切换，不跳路由）
    const pathBefore = router.currentRoute.value.fullPath
    await wrapper!
      .findAll('button')
      .find((b) => b.text().trim() === '日程')!
      .trigger('click')
    await waitText('交水电费')
    expect(router.currentRoute.value.fullPath).toBe(pathBefore)

    // 日程顺序：今天（第一组）→ 逾期 → 接下来 7 天
    const scheduleText = wrapper!.text()
    expect(scheduleText).toContain('逾期 1 天')
    expect(scheduleText).toContain('等张三')
    expect(scheduleText).toContain('进行项目')
    // 项目标签带绿色胶囊与图标，比普通说明文字更醒目
    const projectTag = wrapper!
      .findAll('span')
      .find((s) => s.classes().includes('bg-primary-100') && s.text().includes('进行项目'))
    expect(projectTag).toBeTruthy()
    expect(scheduleText.indexOf('今天')).toBeLessThan(scheduleText.indexOf('逾期'))
    // 委派到点：行内给出「改期」
    const rescheduleBtn = wrapper!.findAll('button').find((b) => b.text().trim() === '改期')
    expect(rescheduleBtn).toBeTruthy()
    await rescheduleBtn!.trigger('click')

    // 改期到明天
    await waitPresent('[role="dialog"][aria-label="改跟进时间"]')
    const newFollowUp = tomorrowAt(10, 0)
    await pickDateTime('#reschedule-time', newFollowUp, true)
    await clickBodyButton(/^确定改期$/)
    await waitGone('[role="dialog"][aria-label="改跟进时间"]')

    expect(db.rows('items').find((r) => r.id === 'i-wait')).toMatchObject({
      status: 'waiting',
      follow_up_at: newFollowUp
    })
    await waitText('明天 ')
    expect(wrapper!.findAll('button').some((b) => b.text().trim() === '改期')).toBe(false)

    // 完成委派的 #next → 追问 → 选「暂时想不出 → 标记停滞」
    await wrapper!.find('button[aria-label="完成：跟进张三的材料"]').trigger('click')
    await waitPresent('[role="dialog"][aria-label="项目下一个动作"]')
    await waitBodyText('「进行项目」的下一个动作是什么？')
    await clickBodyButton(/^暂时想不出$/)
    await waitGone('[role="dialog"][aria-label="项目下一个动作"]')

    const stalledActive = db.rows('projects').find((r) => r.id === 'p-active')!
    expect(typeof stalledActive.stalled_since).toBe('number')
    expect(useItemStore().pendingFollowUpProjects).toHaveLength(0)

    // 停滞项目补一个下一步（项目详情）
    await wrapper!
      .findAll('button')
      .find((b) => b.text().trim() === '项目')!
      .trigger('click')
    await waitText('进行项目')
    expect(wrapper!.text()).not.toContain('推进中')
    const newProjectCard = wrapper!.findAll('button').find((b) => b.text().includes('新项目'))
    expect(newProjectCard).toBeTruthy()
    await newProjectCard!.trigger('click')
    await waitPath('/items/project/p-new')
    await waitText('已停滞 2 天')
    await findButton('添加下一步').trigger('click')
    const detailNextAt = tomorrowAt(11, 0)
    await wrapper!.find('#detail-next-content').setValue('列材料清单')
    await pickDateTime('#detail-next-time', detailNextAt)
    await findButton('保存下一步').trigger('click')
    await waitText('列材料清单')

    const pNew = db.rows('projects').find((r) => r.id === 'p-new')!
    expect(pNew.stalled_since ?? null).toBeNull()
    expect(db.rows('items').find((r) => r.content === '列材料清单')).toMatchObject({
      content: '列材料清单',
      status: 'actionable',
      project_id: 'p-new',
      scheduled_at: detailNextAt
    })

    // 以后再说：旧链接仍然能用，会落到事项页的第三个标签
    await router.push('/items/someday')
    await waitPath('/items')
    expect(router.currentRoute.value.query.view).toBe('someday')
    await waitText('学吉他')

    // 学吉他：删除
    const guitarCard = wrapper!.findAll('li').find((li) => li.text().includes('学吉他'))!
    const deleteBtn = guitarCard.findAll('button').find((b) => b.text().trim() === '删除')!
    await deleteBtn.trigger('click')
    await vi.waitFor(() => {
      expect(db.rows('items').find((r) => r.id === 'i-someday')!.status).toBe('dropped')
    }, WAIT)
    await vi.waitFor(() => {
      expect(wrapper!.findAll('li').some((li) => li.text().includes('学吉他'))).toBe(false)
    }, WAIT)

    // 学游泳：变成项目（预填条目内容并回到以后再说）
    const swimCard = wrapper!.findAll('li').find((li) => li.text().includes('学游泳'))!
    await swimCard
      .findAll('button')
      .find((b) => b.text().trim() === '变成项目')!
      .trigger('click')
    await waitPath('/items/project/create')
    expect((wrapper!.find('#project-title').element as HTMLInputElement).value).toBe('学游泳')
    expect((wrapper!.find('#project-next-content').element as HTMLInputElement).value).toBe(
      '学游泳'
    )
    await wrapper!.find('#project-outcome').setValue('能连续游 50 米')
    await pickDateTime('#project-next-time', tomorrowAt(18, 0))
    await wrapper!.find('form').trigger('submit')
    await waitPath('/items')
    expect(router.currentRoute.value.query.view).toBe('someday')

    const swimItem = db.rows('items').find((r) => r.id === 'i-someday-2')!
    expect(swimItem).toMatchObject({
      status: 'actionable',
      content: '学游泳',
      scheduled_at: tomorrowAt(18, 0)
    })
    const swimProject = db.rows('projects').find((r) => r.title === '学游泳')!
    expect(swimItem.project_id).toBe(swimProject.id)
    expect(swimProject).not.toHaveProperty('next_action_id')

    // 剩下的旧念头：定个时间进入日程
    await waitText('旧念头')
    const oldCard = wrapper!.findAll('li').find((li) => li.text().includes('旧念头'))!
    await oldCard
      .findAll('button')
      .find((b) => b.text().trim() === '定个时间')!
      .trigger('click')
    await pickDateTime('#someday-time-i-someday-3', tomorrowAt(20, 0))
    await oldCard
      .findAll('button')
      .find((b) => b.text().trim() === '放进日程')!
      .trigger('click')
    await waitText('没有以后再说的事')
    expect(db.rows('items').find((r) => r.id === 'i-someday-3')).toMatchObject({
      status: 'actionable',
      scheduled_at: tomorrowAt(20, 0)
    })
  })
})

describe('事项页标签', () => {
  it('日程 / 项目 / 以后再说 三个标签，页脚不再挂入口', async () => {
    db.seed('items', [
      {
        id: 's1',
        owner_id: 'user-1',
        content: '学吉他',
        status: 'someday',
        project_id: null,
        scheduled_at: null,
        is_hard_time: false,
        waiting_for: null,
        follow_up_at: null,
        created_at: 1,
        completed_at: null
      }
    ])

    await mountAppSignedIn('/items')
    const tabs = () => wrapper!.findAll('[role="tab"]')
    await vi.waitFor(() => {
      expect(tabs().map((tab) => tab.text())).toEqual(['日程', '项目', '以后再说'])
    }, WAIT)
    // 原来挂在页脚的那条入口已经没有了
    expect(wrapper!.findAll('a').some((link) => link.text().includes('以后再说'))).toBe(false)

    await tabs()
      .find((tab) => tab.text() === '以后再说')!
      .trigger('click')
    await waitText('学吉他')
    expect(
      tabs()
        .find((tab) => tab.text() === '以后再说')!
        .attributes('aria-selected')
    ).toBe('true')
    // 切标签不跳路由
    expect(router.currentRoute.value.path).toBe('/items')
  })
})

describe('日程编辑与设置清空（含事项域）', () => {
  it('点击条目编辑内容与硬性时间，写入云端并刷新视图', async () => {
    db.seed('items', [
      {
        id: 'i-edit',
        owner_id: 'user-1',
        content: '旧内容',
        status: 'actionable',
        project_id: null,
        scheduled_at: todayAt(0, 30),
        is_hard_time: false,
        waiting_for: null,
        follow_up_at: null,
        created_at: 1,
        completed_at: null
      }
    ])

    await mountAppSignedIn('/items')
    await waitText('旧内容')

    const entryButton = wrapper!.findAll('button').find((b) => b.text().includes('旧内容'))
    await entryButton!.trigger('click')
    await waitPresent('[role="dialog"][aria-label="编辑事项"]')

    await setBodyInput('#edit-content', '新内容')
    const hardCheckbox = document.body.querySelector('#edit-hard-time') as HTMLInputElement
    hardCheckbox.checked = true
    hardCheckbox.dispatchEvent(new Event('change', { bubbles: true }))
    await nextTick()
    await clickBodyButton(/^保存$/)

    await waitGone('[role="dialog"][aria-label="编辑事项"]')
    await waitText('新内容')
    await waitText('硬性时间')
    expect(db.rows('items')[0]).toMatchObject({
      content: '新内容',
      is_hard_time: true
    })
  })

  it('日程点圆圈完成：行立即消失但有完成提示，可撤销恢复', async () => {
    db.seed('items', [
      {
        id: 'i-sched',
        owner_id: 'user-1',
        content: '搞卫生',
        status: 'actionable',
        project_id: null,
        scheduled_at: todayAt(21, 30),
        is_hard_time: true,
        waiting_for: null,
        follow_up_at: null,
        created_at: Date.now() - 1000,
        completed_at: null
      }
    ])

    await mountAppSignedIn('/items')
    await waitText('搞卫生')
    await waitText('硬性时间')

    await wrapper!.find('button[aria-label="完成：搞卫生"]').trigger('click')
    await vi.waitFor(() => {
      expect(db.rows('items').find((r) => r.id === 'i-sched')).toMatchObject({
        status: 'done'
      })
    }, WAIT)
    await vi.waitFor(() => {
      expect(wrapper!.find('button[aria-label="完成：搞卫生"]').exists()).toBe(false)
    }, WAIT)
    await waitText('已完成「搞卫生」')

    await findButton('撤销').trigger('click')
    await vi.waitFor(() => {
      expect(db.rows('items').find((r) => r.id === 'i-sched')).toMatchObject({
        status: 'actionable',
        completed_at: null
      })
    }, WAIT)
    await waitText('硬性时间')
    expect(wrapper!.find('button[aria-label="完成：搞卫生"]').exists()).toBe(true)
  })

  it('记录页标出事项状态，并可直接删除今天的事项', async () => {
    db.seed('items', [
      {
        id: 'i-done',
        owner_id: 'user-1',
        content: '搞卫生',
        status: 'done',
        project_id: null,
        scheduled_at: todayAt(0, 30),
        is_hard_time: false,
        waiting_for: null,
        follow_up_at: null,
        created_at: Date.now() - DAY,
        completed_at: todayAt(20, 21)
      },
      {
        id: 'i-open',
        owner_id: 'user-1',
        content: '交报告',
        status: 'actionable',
        project_id: null,
        scheduled_at: todayAt(23, 0),
        is_hard_time: false,
        waiting_for: null,
        follow_up_at: null,
        created_at: Date.now() - 3600_000,
        completed_at: null
      }
    ])

    await mountAppSignedIn('/history')
    await waitText('搞卫生')
    await waitText('已完成')
    await waitText('交报告')
    await waitText('待完成')

    // 取消完成也要二次确认；取消操作后仍保持已完成
    await wrapper!.find('button[aria-label="取消完成：搞卫生"]').trigger('click')
    await waitPresent('button[aria-label="确认取消完成：搞卫生"]')
    await wrapper!.find('button[aria-label="保留完成：搞卫生"]').trigger('click')
    await vi.waitFor(() => {
      expect(wrapper!.find('button[aria-label="确认取消完成：搞卫生"]').exists()).toBe(false)
    }, WAIT)
    expect(db.rows('items').find((r) => r.id === 'i-done')).toMatchObject({ status: 'done' })

    // 确认取消完成 → 回到待完成
    await wrapper!.find('button[aria-label="取消完成：搞卫生"]').trigger('click')
    await wrapper!.find('button[aria-label="确认取消完成：搞卫生"]').trigger('click')
    await vi.waitFor(() => {
      expect(db.rows('items').find((r) => r.id === 'i-done')).toMatchObject({
        status: 'actionable',
        completed_at: null
      })
    }, WAIT)
    await vi.waitFor(() => {
      expect(wrapper!.text()).not.toContain('已完成')
    }, WAIT)
    expect(wrapper!.text()).toContain('搞卫生')
    expect(wrapper!.text()).toContain('待完成')

    // 点删除先进入二次确认；取消不会改动数据
    await wrapper!.find('button[aria-label="删除事项：搞卫生"]').trigger('click')
    await waitPresent('button[aria-label="确认删除：搞卫生"]')
    expect(wrapper!.find('button[aria-label="取消删除：搞卫生"]').exists()).toBe(true)
    await wrapper!.find('button[aria-label="取消删除：搞卫生"]').trigger('click')
    await vi.waitFor(() => {
      expect(wrapper!.find('button[aria-label="确认删除：搞卫生"]').exists()).toBe(false)
    }, WAIT)
    expect(db.rows('items').find((r) => r.id === 'i-done')).toMatchObject({ status: 'actionable' })
    expect(wrapper!.text()).toContain('搞卫生')

    // 再次删除并确认 → 标记 dropped 并从当天列表移除
    await wrapper!.find('button[aria-label="删除事项：搞卫生"]').trigger('click')
    await wrapper!.find('button[aria-label="确认删除：搞卫生"]').trigger('click')
    await vi.waitFor(() => {
      expect(db.rows('items').find((r) => r.id === 'i-done')).toMatchObject({ status: 'dropped' })
    }, WAIT)
    await vi.waitFor(() => {
      expect(wrapper!.text()).not.toContain('搞卫生')
    }, WAIT)
    expect(wrapper!.text()).toContain('交报告')

    await wrapper!.find('button[aria-label="删除事项：交报告"]').trigger('click')
    await wrapper!.find('button[aria-label="确认删除：交报告"]').trigger('click')
    await vi.waitFor(() => {
      expect(db.rows('items').find((r) => r.id === 'i-open')).toMatchObject({ status: 'dropped' })
    }, WAIT)
    await waitText('今天还没有安排')
  })

  it('记录页过去日期的事项不提供取消完成，回到今天仍提供', async () => {
    const yesterday = new Date()
    yesterday.setHours(12, 0, 0, 0)
    yesterday.setDate(yesterday.getDate() - 1)
    db.seed('items', [
      {
        id: 'i-yesterday-done',
        owner_id: 'user-1',
        content: '昨天做完的事',
        status: 'done',
        project_id: null,
        scheduled_at: yesterday.getTime() - 3600_000,
        is_hard_time: false,
        waiting_for: null,
        follow_up_at: null,
        created_at: Date.now() - 2 * DAY,
        completed_at: yesterday.getTime()
      },
      {
        id: 'i-today-done',
        owner_id: 'user-1',
        content: '今天做完的事',
        status: 'done',
        project_id: null,
        scheduled_at: todayAt(0, 30),
        is_hard_time: false,
        waiting_for: null,
        follow_up_at: null,
        created_at: Date.now() - 2 * DAY,
        completed_at: Date.now()
      }
    ])

    await mountAppSignedIn('/history')
    await waitText('今天做完的事')
    expect(wrapper!.find('button[aria-label="取消完成：今天做完的事"]').exists()).toBe(true)

    // 切到昨天（1 号时昨天在上个月，先翻上个月）
    const now = new Date()
    if (yesterday.getMonth() !== now.getMonth()) {
      await wrapper!.find('[aria-label="上个月"]').trigger('click')
      await nextTick()
    }
    const yesterdayBtn = wrapper!
      .findAll('button.day')
      .find((b) => b.text() === String(yesterday.getDate()))
    expect(yesterdayBtn).toBeTruthy()
    await yesterdayBtn!.trigger('click')
    await waitText('昨天做完的事')
    expect(wrapper!.text()).toContain('已完成')
    expect(wrapper!.find('button[aria-label="取消完成：昨天做完的事"]').exists()).toBe(false)
    expect(db.rows('items').find((r) => r.id === 'i-yesterday-done')).toMatchObject({
      status: 'done'
    })

    // 点回今天（aria-current="date"）恢复取消完成入口
    await wrapper!.find('button.day[aria-current="date"]').trigger('click')
    await waitText('今天做完的事')
    expect(wrapper!.find('button[aria-label="取消完成：今天做完的事"]').exists()).toBe(true)
  })

  it('设置页显示事项数量，清除数据同时清空 projects 与 items', async () => {
    db.seed('projects', [
      {
        id: 'p1',
        owner_id: 'user-1',
        title: '换房',
        outcome: '拿证',
        stalled_since: Date.now() - DAY,
        created_at: 1,
        completed_at: null,
        archived: false
      }
    ])
    db.seed('items', [
      {
        id: 'i1',
        owner_id: 'user-1',
        content: '约看房',
        status: 'someday',
        project_id: null,
        scheduled_at: null,
        is_hard_time: false,
        waiting_for: null,
        follow_up_at: null,
        created_at: 1,
        completed_at: null
      }
    ])

    await mountAppSignedIn('/settings')
    await waitText('1 个项目')
    await waitText('1 条事项')

    await findButton('清除所有数据').trigger('click')
    await waitBodyText('会清空云端的任务、冲动记录、打卡记录，以及全部事项和项目')
    await clickBodyButton(/^确认清除$/)

    await vi.waitFor(() => {
      expect(db.rows('projects')).toHaveLength(0)
      expect(db.rows('items')).toHaveLength(0)
      expect(useItemStore().projects).toHaveLength(0)
      expect(useItemStore().items).toHaveLength(0)
    }, WAIT)
    await waitText('0 个项目')
    await waitText('0 条事项')
  })
})

describe('首页事项冒烟：完成 / 撤销 / 项目追问', () => {
  it('在首页完成今日与逾期事项，项目最后一步完成后就地追问', async () => {
    const base = {
      owner_id: 'user-1',
      status: 'actionable',
      project_id: null,
      is_hard_time: false,
      waiting_for: null,
      follow_up_at: null,
      created_at: 1,
      completed_at: null
    }
    db.seed('projects', [
      {
        id: 'p1',
        owner_id: 'user-1',
        title: '换房',
        outcome: '拿到房产证',
        stalled_since: null,
        created_at: 1,
        completed_at: null,
        archived: false
      }
    ])
    db.seed('items', [
      { ...base, id: 'a', content: '搞卫生', scheduled_at: yesterdayAt(9) },
      { ...base, id: 'b', content: '约中介', project_id: 'p1', scheduled_at: todayAt(12) }
    ])
    const statusOf = (id: string) => db.rows('items').find((r) => r.id === id)!.status

    await mountAppSignedIn('/')
    await waitText('今日事项')
    await waitText('逾期 1 天')

    await wrapper!.find('button[aria-label="完成：搞卫生"]').trigger('click')
    await waitText('已完成「搞卫生」')
    expect(statusOf('a')).toBe('done')
    await findButton('撤销').trigger('click')
    await vi.waitFor(() => {
      expect(statusOf('a')).toBe('actionable')
      expect(wrapper!.find('button[aria-label="完成：搞卫生"]').exists()).toBe(true)
    }, WAIT)

    await wrapper!.find('button[aria-label="完成：约中介"]').trigger('click')
    await waitBodyText('「换房」的下一个动作是什么？')
    findBodyButton('暂时想不出').click()
    await waitGone('[role="dialog"][aria-label="项目下一个动作"]')
    expect(db.rows('projects')[0].stalled_since).toBeTruthy()
    expect(router.currentRoute.value.path).toBe('/')
  })
})

describe('慢网冒烟：点了立刻有反应、不重复提交、失败说清楚', () => {
  const base = {
    owner_id: 'user-1',
    status: 'actionable',
    project_id: null,
    is_hard_time: false,
    waiting_for: null,
    follow_up_at: null,
    created_at: 1,
    completed_at: null
  }
  const statusOf = (id: string) => db.rows('items').find((r) => r.id === id)!.status
  const itemWrites = () => db.calls.filter((c) => c.table === 'items' && c.op === 'update')
  const pill = () => wrapper!.find('.save-status')

  afterEach(() => db.release())

  it('首页完成：连点只发一次，圆圈涨水、顶部提示保存中，存好后给完成提示', async () => {
    db.seed('items', [{ ...base, id: 'a', content: '交电费', scheduled_at: todayAt(12) }])
    await mountAppSignedIn('/')
    await waitText('交电费')

    db.hold()
    const tick = () => wrapper!.find('button[aria-label="完成：交电费"]')
    await tick().trigger('click')
    await tick().trigger('click')
    expect(tick().attributes('aria-busy')).toBe('true')
    expect(tick().attributes('disabled')).toBeDefined()
    await vi.waitFor(() => expect(pill().text()).toBe('保存中'), WAIT)

    db.release()
    await waitText('已完成「交电费」')
    expect(itemWrites()).toHaveLength(1)
    expect(statusOf('a')).toBe('done')
    await vi.waitFor(() => expect(pill().exists()).toBe(false), WAIT)
  })

  it('收件箱：一条在保存时，其他条照常能处理', async () => {
    db.seed('items', [
      { ...base, id: 'a', status: 'inbox', content: '回消息', scheduled_at: null },
      { ...base, id: 'b', status: 'inbox', content: '旧传单', scheduled_at: null }
    ])
    await mountAppSignedIn('/items/inbox')
    await waitText('旧传单')

    const rowOf = (content: string) =>
      wrapper!.findAll('li').find((li) => li.text().includes(content))!
    const chip = (content: string, label: string) =>
      rowOf(content)
        .findAll('button')
        .find((b) => b.text().trim() === label)!

    db.hold()
    await wrapper!.find('button[aria-label="完成：回消息"]').trigger('click')
    expect(wrapper!.find('button[aria-label="完成：回消息"]').attributes('aria-busy')).toBe('true')
    // 同一条的其他操作暂时锁住
    expect(chip('回消息', '以后再说').attributes('disabled')).toBeDefined()

    // 切到另一条照常能处理
    await rowOf('旧传单').find('button[aria-expanded]').trigger('click')
    expect(chip('旧传单', '以后再说').attributes('disabled')).toBeUndefined()
    await chip('旧传单', '以后再说').trigger('click')
    expect(chip('旧传单', '以后再说').attributes('aria-busy')).toBe('true')

    db.release()
    await vi.waitFor(() => {
      expect(statusOf('a')).toBe('done')
      expect(statusOf('b')).toBe('someday')
    }, WAIT)
  })

  it('先停 60 秒：慢网下连点只建一条冲动记录', async () => {
    await mountAppSignedIn('/')
    await waitText('先停 60 秒')

    db.hold()
    await findButton('先停 60 秒').trigger('click')
    await findButton('先停 60 秒').trigger('click')
    expect(findButton('先停 60 秒').attributes('aria-busy')).toBe('true')

    db.release()
    await waitPath('/intervention')
    expect(db.rows('urge_logs')).toHaveLength(1)
  })

  it('超时：说清楚网络太慢，事项留在原处，可以再点', async () => {
    db.seed('items', [{ ...base, id: 'a', content: '交电费', scheduled_at: todayAt(12) }])
    await mountAppSignedIn('/')
    await waitText('交电费')

    db.nextError = {
      kind: 'network',
      message: 'request failed before a response was received',
      cause: { name: 'TimeoutError' }
    } as never
    const tick = () => wrapper!.find('button[aria-label="完成：交电费"]')
    await tick().trigger('click')
    await waitText('网络太慢，一直没有回应，请稍后重试')
    expect(statusOf('a')).toBe('actionable')
    expect(tick().attributes('aria-busy')).toBe('false')

    await tick().trigger('click')
    await waitText('已完成「交电费」')
    expect(statusOf('a')).toBe('done')
  })
})

describe('收件箱：一次处理一条', () => {
  it('只有当前这条展开操作；点别的条目切过去；处理完自动轮到下一条', async () => {
    const inbox = (id: string, content: string, created: number) => ({
      id,
      owner_id: 'user-1',
      content,
      status: 'inbox',
      project_id: null,
      scheduled_at: null,
      is_hard_time: false,
      waiting_for: null,
      follow_up_at: null,
      created_at: created,
      completed_at: null
    })
    db.seed('items', [inbox('a', '买猫粮', 1), inbox('b', '约牙医', 2), inbox('c', '修自行车', 3)])
    await mountAppSignedIn('/items/inbox')
    await waitText('3 条待处理')

    const rowOf = (content: string) =>
      wrapper!.findAll('li').find((li) => li.text().includes(content))!
    const actionsOf = (content: string) =>
      rowOf(content)
        .findAll('.action-tile')
        .map((b) => b.text().trim())
    const expanded = () =>
      wrapper!
        .findAll('button[aria-expanded="true"]')
        .filter((b) => !b.classes('action-tile'))
        .map((b) => b.text().trim())

    // 默认展开第一条，操作齐全；其余折叠
    expect(expanded()).toEqual(['买猫粮'])
    expect(actionsOf('买猫粮')).toEqual(['定时间', '委派', '变成项目', '以后再说', '删除'])
    expect(actionsOf('约牙医')).toEqual([])
    // 折叠的条目也能直接打勾完成
    expect(rowOf('修自行车').find('button[aria-label="完成：修自行车"]').exists()).toBe(true)

    // 点第三条切过去，第一条收起
    await rowOf('修自行车').find('button[aria-expanded]').trigger('click')
    expect(expanded()).toEqual(['修自行车'])
    expect(actionsOf('买猫粮')).toEqual([])

    // 处理掉当前这条，自动轮到剩下的第一条
    await rowOf('修自行车')
      .findAll('.action-tile')
      .find((b) => b.text().trim() === '以后再说')!
      .trigger('click')
    await vi.waitFor(() => expect(expanded()).toEqual(['买猫粮']), WAIT)
    await waitText('2 条待处理')
  })
})

describe('项目冒烟：随时结束（完成了 / 不做了）与重新打开', () => {
  it('还有下一步的项目选「不做了」，剩下的移到以后再说；归档显示放弃；可以重新打开', async () => {
    db.seed('projects', [
      {
        id: 'p1',
        owner_id: 'user-1',
        title: '学吉他',
        outcome: '能弹完整一首歌',
        stalled_since: null,
        created_at: 1,
        completed_at: null,
        archived: false
      }
    ])
    db.seed('items', [
      {
        id: 'n1',
        owner_id: 'user-1',
        content: '买一把入门吉他',
        status: 'actionable',
        project_id: 'p1',
        scheduled_at: tomorrowAt(10),
        is_hard_time: false,
        waiting_for: null,
        follow_up_at: null,
        created_at: 2,
        completed_at: null
      }
    ])
    await mountAppSignedIn('/items/project/p1')
    await waitText('买一把入门吉他')

    await findButton('结束项目').trigger('click')
    await waitBodyText('结束「学吉他」')
    await waitBodyText('还有 1 条下一步没做')
    findBodyButton('移到以后再说').click()
    await nextTick()
    findBodyButton(/^不做了$/).click()

    await waitText('已放下「学吉他」')
    await waitText('放弃于')
    expect(db.rows('projects')[0]).toMatchObject({ archived: true, ended_reason: 'dropped' })
    expect(db.rows('items')[0]).toMatchObject({ status: 'someday', project_id: null })
    expect(wrapper!.text()).not.toContain('结束项目')

    // 项目页的已归档里标出「放弃」
    await router.push('/items?view=projects')
    await findButton('已归档').trigger('click')
    await vi.waitFor(() => {
      const row = wrapper!.findAll('li').find((li) => li.text().includes('学吉他'))
      expect(row?.text()).toContain('放弃')
    }, WAIT)

    // 重新打开：回到停滞，等着加下一步
    await router.push('/items/project/p1')
    await findButton('重新打开').trigger('click')
    await waitText('刚刚停滞')
    expect(db.rows('projects')[0]).toMatchObject({ archived: false, ended_reason: null })
    expect(findButton('添加下一步').exists()).toBe(true)
  })

  it('停滞的项目也能直接选「完成了」', async () => {
    db.seed('projects', [
      {
        id: 'p2',
        owner_id: 'user-1',
        title: '办护照',
        outcome: '拿到新护照',
        stalled_since: yesterdayAt(9),
        created_at: 1,
        completed_at: null,
        archived: false
      }
    ])
    await mountAppSignedIn('/items/project/p2')
    await waitText('已停滞')

    await findButton('结束项目').trigger('click')
    await waitBodyText('结束「办护照」')
    // 没有剩下的下一步时不问怎么处理
    expect(document.body.textContent).not.toContain('条下一步没做')
    findBodyButton(/^完成了$/).click()

    await waitText('「办护照」完成了')
    await waitText('完成于')
    expect(db.rows('projects')[0]).toMatchObject({ archived: true, stalled_since: null })
  })
})

describe('日程事项：不做了 / 以后再说', () => {
  const row = (id: string, content: string) => ({
    id,
    owner_id: 'user-1',
    content,
    status: 'actionable',
    project_id: null,
    scheduled_at: todayAt(15),
    is_hard_time: false,
    waiting_for: null,
    follow_up_at: null,
    created_at: 1,
    completed_at: null
  })
  const statusOf = (id: string) => db.rows('items').find((r) => r.id === id)!.status
  /** 只在编辑面板里找按钮：页面上还有同名的「以后再说」标签页 */
  const sheetButton = (label: string) =>
    Array.from(
      document.querySelectorAll<HTMLButtonElement>('[role="dialog"][aria-label="编辑事项"] button')
    ).find((b) => b.textContent?.trim() === label)!
  const openEdit = async (content: string) => {
    await wrapper!
      .findAll('button')
      .find((b) => b.text().includes(content))!
      .trigger('click')
    await waitPresent('[role="dialog"][aria-label="编辑事项"]')
  }

  it('编辑面板里点「不做了」：事项离开日程，提示里可以撤销', async () => {
    db.seed('items', [row('a', '交报销单')])
    await mountAppSignedIn('/items')
    await waitText('交报销单')

    await openEdit('交报销单')
    sheetButton('不做了').click()
    await waitText('已放下「交报销单」')
    await waitGone('[role="dialog"][aria-label="编辑事项"]')
    expect(statusOf('a')).toBe('dropped')
    expect(wrapper!.find('button[aria-label="完成：交报销单"]').exists()).toBe(false)

    await findButton('撤销').trigger('click')
    await waitText('已撤销，事项回到原处')
    expect(statusOf('a')).toBe('actionable')
    expect(wrapper!.find('button[aria-label="完成：交报销单"]').exists()).toBe(true)
  })

  it('编辑面板里点「以后再说」：移到以后再说标签', async () => {
    db.seed('items', [row('b', '研究一下咖啡机')])
    await mountAppSignedIn('/items')
    await waitText('研究一下咖啡机')

    await openEdit('研究一下咖啡机')
    sheetButton('以后再说').click()
    await waitText('「研究一下咖啡机」移到以后再说了')
    expect(statusOf('b')).toBe('someday')

    await router.push('/items?view=someday')
    await waitText('研究一下咖啡机')
  })
})
