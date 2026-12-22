import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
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

import { useItemStore } from '@/stores/useItemStore'
import type { Item, Project } from '@/types'

let db: FakeDb
let auth: FakeAuth

const T = new Date(2026, 11, 22, 10, 0, 0).getTime()

const projectRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'p1',
  owner_id: 'user-1',
  title: '换房',
  outcome: '拿到房产证 + 公积金贷款申请提交',
  next_action_id: null,
  stalled_since: null,
  created_at: T - 1000,
  completed_at: null,
  archived: false,
  ...overrides
})

const itemRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'i1',
  owner_id: 'user-1',
  content: '约中介看房',
  status: 'actionable',
  project_id: null,
  scheduled_at: T,
  is_hard_time: false,
  waiting_for: null,
  follow_up_at: null,
  created_at: T - 500,
  completed_at: null,
  ...overrides
})

beforeEach(() => {
  setActivePinia(createPinia())
  db = createFakeDb()
  auth = createFakeAuth()
  h.db = db
  h.auth = auth
})

describe('loadFromCloud 与 reset', () => {
  it('把 projects / items 行正确映射为业务对象', async () => {
    db.seed('projects', projectRow({ id: 'p1', next_action_id: 'i1', stalled_since: 123 }))
    db.seed('items', itemRow({ id: 'i1', project_id: 'p1', is_hard_time: true, completed_at: null }))

    const store = useItemStore()
    await store.loadFromCloud()

    expect(store.loaded).toBe(true)
    expect(store.loading).toBe(false)
    expect(store.loadingError).toBeNull()
    expect(store.projects[0]).toEqual<Project>({
      id: 'p1',
      title: '换房',
      outcome: '拿到房产证 + 公积金贷款申请提交',
      nextActionId: 'i1',
      stalledSince: 123,
      createdAt: T - 1000,
      completedAt: null,
      archived: false
    })
    expect(store.items[0]).toEqual<Item>({
      id: 'i1',
      content: '约中介看房',
      status: 'actionable',
      projectId: 'p1',
      scheduledAt: T,
      isHardTime: true,
      waitingFor: null,
      followUpAt: null,
      createdAt: T - 500,
      completedAt: null
    })
  })

  it('加载失败记录 loadingError 并抛出；reset 清空状态', async () => {
    db.tableErrors.projects = { code: '42501', message: 'permission denied' }
    const store = useItemStore()
    await expect(store.loadFromCloud()).rejects.toThrow('没有权限操作这条云端数据')
    expect(store.loaded).toBe(false)
    expect(store.loadingError).toBe('没有权限操作这条云端数据')

    store.reset()
    expect(store.projects).toEqual([])
    expect(store.items).toEqual([])
    expect(store.loaded).toBe(false)
    expect(store.loadingError).toBeNull()
  })
})

describe('捕获与收件箱', () => {
  it('captureToInbox 写库并追加到内存，自动去除首尾空白', async () => {
    const store = useItemStore()
    const item = await store.captureToInbox('  买猫粮  ')

    expect(item).toMatchObject({
      content: '买猫粮',
      status: 'inbox',
      projectId: null,
      scheduledAt: null,
      isHardTime: false,
      waitingFor: null,
      followUpAt: null,
      completedAt: null
    })
    expect(db.rows('items')).toHaveLength(1)
    expect(db.rows('items')[0]).toMatchObject({
      owner_id: 'user-1',
      content: '买猫粮',
      status: 'inbox'
    })
    expect(db.rows('items')[0]).not.toHaveProperty('owner_id', undefined)
    expect(store.inboxCount).toBe(1)
    expect(store.inboxItems.map((i) => i.id)).toEqual([item.id])
  })

  it('空内容不落库、不污染状态', async () => {
    const store = useItemStore()
    await expect(store.captureToInbox('   ')).rejects.toThrow('写点什么再加入收件箱')
    expect(db.rows('items')).toHaveLength(0)
    expect(store.items).toHaveLength(0)
  })

  it('写库失败时不改内存', async () => {
    db.tableErrors.items = { code: '42501', message: 'permission denied' }
    const store = useItemStore()
    await expect(store.captureToInbox('会被拒绝')).rejects.toThrow('没有权限操作这条云端数据')
    expect(store.items).toHaveLength(0)
    expect(store.inboxCount).toBe(0)
  })
})

describe('收件箱向导与以后再说', () => {
  const seedInbox = async (store: ReturnType<typeof useItemStore>) => {
    const a = await store.captureToInbox('两分钟内能做完的事')
    const b = await store.captureToInbox('需要定时间的事')
    const c = await store.captureToInbox('要委派的事')
    const d = await store.captureToInbox('不着急的事')
    return { a, b, c, d }
  }

  it('两分钟内做完：完成 inbox 条目，不触发项目追问', async () => {
    const store = useItemStore()
    const item = await store.captureToInbox('回一条消息')

    const result = await store.completeItem(item.id)
    expect(result).toEqual({ needsFollowUp: false, projectId: null })
    expect(db.rows('items')[0]).toMatchObject({ status: 'done' })
    expect(db.rows('items')[0].completed_at).toBeTypeOf('number')
    expect(store.inboxCount).toBe(0)
  })

  it('定个时间：转为 actionable 必须带 scheduledAt 并写入数据库', async () => {
    const store = useItemStore()
    const { b } = await seedInbox(store)

    await expect(store.scheduleItem(b.id, null as unknown as number)).rejects.toThrow(
      '请选择计划时间'
    )
    expect(db.rows('items').find((r) => r.id === b.id)!.status).toBe('inbox')

    await store.scheduleItem(b.id, T)
    expect(db.rows('items').find((r) => r.id === b.id)).toMatchObject({
      status: 'actionable',
      scheduled_at: T,
      is_hard_time: false
    })
    expect(store.getItem(b.id)).toMatchObject({ status: 'actionable', scheduledAt: T })
    expect(store.inboxCount).toBe(3)
  })

  it('委派出去：跟进人与跟进时间必填，成功后为 waiting', async () => {
    const store = useItemStore()
    const { c } = await seedInbox(store)

    await expect(store.delegateItem(c.id, '  ', T)).rejects.toThrow('请填写跟进对象')
    await expect(store.delegateItem(c.id, '张三', null as unknown as number)).rejects.toThrow(
      '请选择跟进时间'
    )

    await store.delegateItem(c.id, ' 张三 ', T)
    expect(db.rows('items').find((r) => r.id === c.id)).toMatchObject({
      status: 'waiting',
      waiting_for: '张三',
      follow_up_at: T,
      scheduled_at: null,
      is_hard_time: false
    })
    expect(store.getItem(c.id)).toMatchObject({
      status: 'waiting',
      waitingFor: '张三',
      followUpAt: T,
      scheduledAt: null
    })
  })

  it('以后再说 / 删除：状态落库且离开收件箱', async () => {
    const store = useItemStore()
    const { a, d } = await seedInbox(store)

    await store.moveToSomeday(d.id)
    expect(store.getItem(d.id)).toMatchObject({
      status: 'someday',
      projectId: null,
      scheduledAt: null,
      isHardTime: false,
      waitingFor: null,
      followUpAt: null
    })
    expect(db.rows('items').find((r) => r.id === d.id)).toMatchObject({ status: 'someday' })
    expect(store.somedayItems.map((i) => i.id)).toEqual([d.id])

    await store.dropItem(a.id)
    expect(db.rows('items').find((r) => r.id === a.id)).toMatchObject({ status: 'dropped' })
    expect(store.inboxCount).toBe(2)
  })
})

describe('创建项目（强制完成的样子 + #next）', () => {
  it('校验三个必填项，缺一不写库', async () => {
    const store = useItemStore()
    const nextAction = { content: '约中介看房', scheduledAt: T }

    await expect(
      store.createProject({ title: ' ', outcome: '拿证', nextAction })
    ).rejects.toThrow('请填写项目名称')
    await expect(
      store.createProject({ title: '换房', outcome: '  ', nextAction })
    ).rejects.toThrow('请填写「这件事做到什么算完」')
    await expect(
      store.createProject({
        title: '换房',
        outcome: '拿证',
        nextAction: { content: ' ', scheduledAt: T }
      })
    ).rejects.toThrow('请填写下一个具体动作')
    await expect(
      store.createProject({
        title: '换房',
        outcome: '拿证',
        nextAction: { content: '约中介看房', scheduledAt: null as unknown as number }
      })
    ).rejects.toThrow('请为下一个动作选择时间')
    expect(db.rows('projects')).toHaveLength(0)
    expect(db.rows('items')).toHaveLength(0)
  })

  it('创建成功：项目 #next 指向新建的 actionable 条目，stalledSince 为空', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿到房产证',
      nextAction: { content: '约中介看房', scheduledAt: T, isHardTime: true }
    })

    expect(project).toMatchObject({
      title: '换房',
      outcome: '拿到房产证',
      stalledSince: null,
      completedAt: null,
      archived: false
    })
    expect(project.nextActionId).toBeTruthy()

    const item = store.getItem(project.nextActionId!)!
    expect(item).toMatchObject({
      content: '约中介看房',
      status: 'actionable',
      projectId: project.id,
      scheduledAt: T,
      isHardTime: true
    })

    expect(db.rows('projects')[0]).toMatchObject({
      owner_id: 'user-1',
      id: project.id,
      next_action_id: item.id,
      stalled_since: null,
      archived: false
    })
    expect(db.rows('items')[0]).toMatchObject({
      owner_id: 'user-1',
      id: item.id,
      status: 'actionable',
      project_id: project.id,
      scheduled_at: T
    })
    const projectInsert = db.calls.find((c) => c.table === 'projects' && c.op === 'insert')
    expect(projectInsert?.payload).not.toHaveProperty('owner_id')
  })

  it('项目写库失败：回滚已插入的 #next 条目，内存保持为空', async () => {
    db.tableErrors.projects = { code: '42501', message: 'permission denied' }
    const store = useItemStore()

    await expect(
      store.createProject({
        title: '换房',
        outcome: '拿到房产证',
        nextAction: { content: '约中介看房', scheduledAt: T }
      })
    ).rejects.toThrow('没有权限操作这条云端数据')

    expect(db.rows('projects')).toHaveLength(0)
    expect(db.rows('items')).toHaveLength(0)
    expect(store.projects).toHaveLength(0)
    expect(store.items).toHaveLength(0)
  })
})

describe('由条目变成项目（收件箱 / 以后再说）', () => {
  it('收件箱条目转成项目 #next：内容与时间更新，不再留在收件箱', async () => {
    const store = useItemStore()
    const item = await store.captureToInbox('整理报销材料')

    const project = await store.createProjectFromItem(item.id, {
      title: '报销',
      outcome: '收到报销款',
      nextAction: { content: '整理报销材料', scheduledAt: T }
    })

    expect(project.nextActionId).toBe(item.id)
    expect(store.getItem(item.id)).toMatchObject({
      content: '整理报销材料',
      status: 'actionable',
      projectId: project.id,
      scheduledAt: T,
      isHardTime: false
    })
    expect(store.inboxCount).toBe(0)
    expect(db.rows('items').find((r) => r.id === item.id)).toMatchObject({
      status: 'actionable',
      project_id: project.id,
      scheduled_at: T
    })
    expect(db.rows('projects')).toHaveLength(1)
  })

  it('以后再说条目也能变成项目；日程中的条目不允许', async () => {
    const store = useItemStore()
    const someday = await store.captureToInbox('学吉他')
    await store.moveToSomeday(someday.id)
    await store.createProjectFromItem(someday.id, {
      title: '学吉他',
      outcome: '能弹一首完整的歌',
      nextAction: { content: '找一位老师试听', scheduledAt: T }
    })
    expect(store.getItem(someday.id)).toMatchObject({
      status: 'actionable',
      content: '找一位老师试听'
    })

    const actionable = await store.captureToInbox('已经排好时间')
    await store.scheduleItem(actionable.id, T)
    await expect(
      store.createProjectFromItem(actionable.id, {
        title: 'X',
        outcome: 'Y',
        nextAction: { content: 'Z', scheduledAt: T }
      })
    ).rejects.toThrow('只有收件箱或以后再说里的条目可以变成项目')
  })

  it('条目更新失败时回滚刚建的项目', async () => {
    const store = useItemStore()
    const item = await store.captureToInbox('整理报销材料')
    db.tableErrors.items = { code: '42501', message: 'permission denied' }

    await expect(
      store.createProjectFromItem(item.id, {
        title: '报销',
        outcome: '收到报销款',
        nextAction: { content: '整理报销材料', scheduledAt: T }
      })
    ).rejects.toThrow('没有权限操作这条云端数据')

    expect(db.rows('projects')).toHaveLength(0)
    expect(store.projects).toHaveLength(0)
    expect(store.getItem(item.id)).toMatchObject({ status: 'inbox', projectId: null })
  })
})

describe('完成 #next 的追问（6.8）', () => {
  const setupProject = async (store: ReturnType<typeof useItemStore>) => {
    const project = await store.createProject({
      title: '换房',
      outcome: '拿到房产证',
      nextAction: { content: '约中介看房', scheduledAt: T }
    })
    return { project, nextItem: store.getItem(project.nextActionId!)! }
  }

  it('完成项目当前 #next：返回 needsFollowUp 并进入待追问列表', async () => {
    const store = useItemStore()
    const { project, nextItem } = await setupProject(store)

    const result = await store.completeItem(nextItem.id)
    expect(result).toEqual({ needsFollowUp: true, projectId: project.id })
    expect(db.rows('items').find((r) => r.id === nextItem.id)).toMatchObject({
      status: 'done',
      completed_at: expect.any(Number)
    })
    expect(store.pendingFollowUpProjects.map((p) => p.id)).toEqual([project.id])
  })

  it('完成普通单步事项不触发追问', async () => {
    const store = useItemStore()
    const item = await store.captureToInbox('寄快递')
    await store.scheduleItem(item.id, T)

    const result = await store.completeItem(item.id)
    expect(result).toEqual({ needsFollowUp: false, projectId: null })
    expect(store.pendingFollowUpProjects).toHaveLength(0)
  })

  it('填写下一个动作：新建带时间的条目，#next 指向它并清除停滞', async () => {
    const store = useItemStore()
    const { project, nextItem } = await setupProject(store)
    await store.completeItem(nextItem.id)

    await expect(
      store.chooseNextAction(project.id, { content: ' ', scheduledAt: T })
    ).rejects.toThrow('请填写下一个具体动作')
    await expect(
      store.chooseNextAction(project.id, { content: '准备资料', scheduledAt: null as never })
    ).rejects.toThrow('请为下一个动作选择时间')

    const created = await store.chooseNextAction(project.id, {
      content: '准备贷款资料',
      scheduledAt: T + 3600_000
    })
    expect(store.getProject(project.id)).toMatchObject({
      nextActionId: created.id,
      stalledSince: null,
      archived: false
    })
    expect(created).toMatchObject({
      status: 'actionable',
      projectId: project.id,
      scheduledAt: T + 3600_000
    })
    expect(store.pendingFollowUpProjects).toHaveLength(0)
    // 旧 #next 保留为已完成历史
    expect(store.getItem(nextItem.id)).toMatchObject({ status: 'done', projectId: project.id })
  })

  it('项目已有未完成的 #next 时，不允许再追加下一个动作', async () => {
    const store = useItemStore()
    const { project } = await setupProject(store)
    await expect(
      store.chooseNextAction(project.id, { content: '另一个动作', scheduledAt: T })
    ).rejects.toThrow('这个项目已经有下一个动作了，先完成它')
  })

  it('下一个动作写库失败：不改项目 #next、不污染内存', async () => {
    const store = useItemStore()
    const { project, nextItem } = await setupProject(store)
    await store.completeItem(nextItem.id)

    db.tableErrors.projects = { code: '42501', message: 'permission denied' }
    await expect(
      store.chooseNextAction(project.id, { content: '准备贷款资料', scheduledAt: T })
    ).rejects.toThrow('没有权限操作这条云端数据')

    expect(store.getProject(project.id)?.nextActionId).toBe(nextItem.id)
    expect(store.items.filter((i) => i.status === 'actionable')).toHaveLength(0)
    expect(db.rows('items').filter((r) => r.status === 'actionable')).toHaveLength(0)
  })

  it('项目已完成：归档、记录完成时间、清空 #next 与停滞', async () => {
    const store = useItemStore()
    const { project, nextItem } = await setupProject(store)
    await store.completeItem(nextItem.id)

    await store.completeProject(project.id)
    expect(store.getProject(project.id)).toMatchObject({
      archived: true,
      nextActionId: null,
      stalledSince: null,
      completedAt: expect.any(Number)
    })
    expect(db.rows('projects')[0]).toMatchObject({ archived: true, next_action_id: null })
    expect(store.pendingFollowUpProjects).toHaveLength(0)
    // 旧 #next 仍是 done，可作历史
    expect(store.getItem(nextItem.id)?.status).toBe('done')
  })

  it('项目还有未完成的 #next 时不能直接完成或停滞', async () => {
    const store = useItemStore()
    const { project } = await setupProject(store)
    await expect(store.completeProject(project.id)).rejects.toThrow(
      '请先完成当前的下一个动作'
    )
    await expect(store.markProjectStalled(project.id)).rejects.toThrow(
      '请先完成当前的下一个动作'
    )
  })

  it('暂时想不出：标记停滞，nextActionId 置空并记录 stalledSince', async () => {
    const store = useItemStore()
    const { project, nextItem } = await setupProject(store)
    await store.completeItem(nextItem.id)

    const before = Date.now()
    await store.markProjectStalled(project.id)
    const updated = store.getProject(project.id)!
    expect(updated.nextActionId).toBeNull()
    expect(updated.stalledSince).toBeGreaterThanOrEqual(before)
    expect(updated.archived).toBe(false)
    expect(db.rows('projects')[0]).toMatchObject({
      next_action_id: null,
      stalled_since: updated.stalledSince
    })
    expect(store.pendingFollowUpProjects).toHaveLength(0)
    expect(store.getItem(nextItem.id)).toMatchObject({ status: 'done', projectId: project.id })
  })

  it('停滞项目补上 #next 后 stalledSince 清空', async () => {
    const store = useItemStore()
    const { project, nextItem } = await setupProject(store)
    await store.completeItem(nextItem.id)
    await store.markProjectStalled(project.id)

    const item = await store.chooseNextAction(project.id, {
      content: '先问清楚流程',
      scheduledAt: T
    })
    expect(store.getProject(project.id)).toMatchObject({
      nextActionId: item.id,
      stalledSince: null
    })
  })
})

describe('委派跟进', () => {
  it('改期更新 followUpAt 并落库；非委派条目拒绝', async () => {
    const store = useItemStore()
    const item = await store.captureToInbox('等张三的材料')
    await store.delegateItem(item.id, '张三', T)

    await expect(store.rescheduleWaiting(item.id, null as never)).rejects.toThrow(
      '请选择新的跟进时间'
    )
    await store.rescheduleWaiting(item.id, T + 86400_000)
    expect(db.rows('items').find((r) => r.id === item.id)).toMatchObject({
      status: 'waiting',
      follow_up_at: T + 86400_000
    })
    expect(store.getItem(item.id)).toMatchObject({
      status: 'waiting',
      followUpAt: T + 86400_000
    })

    const normal = await store.captureToInbox('普通事')
    await expect(store.rescheduleWaiting(normal.id, T)).rejects.toThrow(
      '只有委派事项可以改跟进时间'
    )
  })

  it('委派的 #next 完成时同样触发项目追问', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '装修',
      outcome: '入住',
      nextAction: { content: '等师傅报价', scheduledAt: T }
    })
    const nextItem = store.getItem(project.nextActionId!)!
    await store.updateItem(nextItem.id, { content: '等师傅报价' })
    // 把 #next 改成委派（通过 store 层需要保持 waiting 状态）
    await store.delegateItem(nextItem.id, '王师傅', T + 1000)
    expect(store.getProject(project.id)?.nextActionId).toBe(nextItem.id)
    expect(store.getItem(nextItem.id)?.status).toBe('waiting')

    const result = await store.completeItem(nextItem.id)
    expect(result).toEqual({ needsFollowUp: true, projectId: project.id })
  })
})

describe('编辑日程条目（内容 / 时间 / 归属）', () => {
  it('修改内容、时间、硬性时间', async () => {
    const store = useItemStore()
    const item = await store.captureToInbox('开会')
    await store.scheduleItem(item.id, T)

    await store.updateItem(item.id, {
      content: '  和客户开会  ',
      scheduledAt: T + 1800_000,
      isHardTime: true
    })
    expect(store.getItem(item.id)).toMatchObject({
      content: '和客户开会',
      scheduledAt: T + 1800_000,
      isHardTime: true
    })
    expect(db.rows('items')[0]).toMatchObject({
      content: '和客户开会',
      scheduled_at: T + 1800_000,
      is_hard_time: true
    })
  })

  it('内容不允许清空；日程条目时间不能为 null', async () => {
    const store = useItemStore()
    const item = await store.captureToInbox('开会')
    await store.scheduleItem(item.id, T)

    await expect(store.updateItem(item.id, { content: ' ' })).rejects.toThrow('事项内容不能为空')
    await expect(store.updateItem(item.id, { scheduledAt: null })).rejects.toThrow(
      '日程事项必须有时间'
    )
    expect(db.rows('items')[0]).toMatchObject({ content: '开会', scheduled_at: T })
  })

  it('把单步事项归入项目：成为该项目 #next 并清空停滞', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })
    await store.completeItem(project.nextActionId!)
    await store.markProjectStalled(project.id)

    const item = await store.captureToInbox('问贷款')
    await store.scheduleItem(item.id, T + 1000)
    await store.updateItem(item.id, { projectId: project.id })

    expect(store.getItem(item.id)).toMatchObject({ projectId: project.id })
    expect(store.getProject(project.id)).toMatchObject({
      nextActionId: item.id,
      stalledSince: null
    })
    expect(db.rows('projects')[0]).toMatchObject({ next_action_id: item.id, stalled_since: null })
  })

  it('目标项目已有未完成 #next 时拒绝归入，不写库', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })
    const item = await store.captureToInbox('问贷款')
    await store.scheduleItem(item.id, T + 1000)

    await expect(store.updateItem(item.id, { projectId: project.id })).rejects.toThrow(
      '这个项目已经有下一个动作了，先完成它'
    )
    expect(store.getItem(item.id)?.projectId).toBeNull()
  })

  it('把 #next 移出项目：旧项目立即进入停滞', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })
    const nextItem = store.getItem(project.nextActionId!)!

    await store.updateItem(nextItem.id, { projectId: null })

    expect(store.getProject(project.id)?.nextActionId).toBeNull()
    expect(store.getProject(project.id)?.stalledSince).toBeTypeOf('number')
    expect(store.getItem(nextItem.id)?.projectId).toBeNull()
    expect(db.rows('projects')[0].next_action_id).toBeNull()
  })

  it('把 #next 从一个项目转到另一个项目：旧项目停滞、新项目接上', async () => {
    const store = useItemStore()
    const p1 = await store.createProject({
      title: 'A',
      outcome: 'A 完成',
      nextAction: { content: 'A1', scheduledAt: T }
    })
    const p2 = await store.createProject({
      title: 'B',
      outcome: 'B 完成',
      nextAction: { content: 'B1', scheduledAt: T }
    })
    await store.completeItem(p2.nextActionId!)
    await store.markProjectStalled(p2.id)

    const aNext = store.getItem(p1.nextActionId!)!
    await store.updateItem(aNext.id, { projectId: p2.id })

    expect(store.getProject(p1.id)?.nextActionId).toBeNull()
    expect(store.getProject(p1.id)?.stalledSince).toBeTypeOf('number')
    expect(store.getProject(p2.id)).toMatchObject({
      nextActionId: aNext.id,
      stalledSince: null
    })
  })

  it('归属更新失败：回滚项目改动，内存不变', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })
    await store.completeItem(project.nextActionId!)
    await store.markProjectStalled(project.id)

    const item = await store.captureToInbox('问贷款')
    await store.scheduleItem(item.id, T + 1000)

    db.tableErrors.items = { code: '42501', message: 'permission denied' }
    await expect(store.updateItem(item.id, { projectId: project.id })).rejects.toThrow(
      '没有权限操作这条云端数据'
    )

    expect(store.getProject(project.id)?.nextActionId).toBeNull()
    expect(db.rows('projects')[0].next_action_id).toBeNull()
    expect(store.getItem(item.id)?.projectId).toBeNull()
  })
})
