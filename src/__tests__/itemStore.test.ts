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
import { ENDED_REASON_MISSING } from '@/services/cloudData'
import type { Item, Project } from '@/types'

let db: FakeDb
let auth: FakeAuth

const T = new Date(2026, 11, 22, 10, 0, 0).getTime()

const projectRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'p1',
  owner_id: 'user-1',
  title: '换房',
  outcome: '拿到房产证 + 公积金贷款申请提交',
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
    db.seed('projects', projectRow({ id: 'p1', stalled_since: 123 }))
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
      stalledSince: 123,
      createdAt: T - 1000,
      completedAt: null,
      archived: false,
      endedReason: null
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

describe('收件箱处理与以后再说', () => {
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

describe('创建项目（强制完成的样子 + 至少一条下一步）', () => {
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

  it('创建成功：生成项目与一条 actionable 下一步，stalledSince 为空', async () => {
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
    expect(project).not.toHaveProperty('nextActionId')

    const openItems = store.getProjectOpenItems(project.id)
    expect(openItems).toHaveLength(1)
    const item = openItems[0]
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
      stalled_since: null,
      archived: false
    })
    expect(db.rows('projects')[0]).not.toHaveProperty('next_action_id')
    expect(db.rows('items')[0]).toMatchObject({
      owner_id: 'user-1',
      id: item.id,
      status: 'actionable',
      project_id: project.id,
      scheduled_at: T
    })
    const projectInsert = db.calls.find((c) => c.table === 'projects' && c.op === 'insert')
    expect(projectInsert?.payload).not.toHaveProperty('owner_id')
    expect(projectInsert?.payload).not.toHaveProperty('next_action_id')
  })

  it('项目写库失败：回滚已插入的下一步条目，内存保持为空', async () => {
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
  it('收件箱条目转成项目第一步：内容与时间更新，不再留在收件箱', async () => {
    const store = useItemStore()
    const item = await store.captureToInbox('整理报销材料')

    const project = await store.createProjectFromItem(item.id, {
      title: '报销',
      outcome: '收到报销款',
      nextAction: { content: '整理报销材料', scheduledAt: T }
    })

    expect(store.getProjectOpenItems(project.id).map((i) => i.id)).toEqual([item.id])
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

describe('项目可以有多个下一步事项', () => {
  it('进行中的项目可以直接追加多条下一步，不打断也不清空其他条目', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '办房产证',
      outcome: '拿到房产证',
      nextAction: { content: '拿户口本照片', scheduledAt: T }
    })

    const second = await store.addNextAction(project.id, {
      content: '拍户主照片',
      scheduledAt: T + 3600_000,
      isHardTime: true
    })
    const third = await store.addNextAction(project.id, {
      content: '去不动产中心提交',
      scheduledAt: T + 7200_000
    })

    expect(store.getProjectOpenItems(project.id).map((i) => i.id)).toEqual([
      store.items.find((i) => i.content === '拿户口本照片')!.id,
      second.id,
      third.id
    ])
    expect(store.getProject(project.id)?.stalledSince).toBeNull()
    expect(store.pendingFollowUpProjects).toHaveLength(0)
    expect(db.rows('items').filter((r) => r.project_id === project.id)).toHaveLength(3)
    expect(db.rows('items').find((r) => r.id === second.id)).toMatchObject({
      status: 'actionable',
      content: '拍户主照片',
      project_id: project.id,
      scheduled_at: T + 3600_000,
      is_hard_time: true
    })
  })

  it('完成多条中的一条：不触发追问；完成最后一条才触发', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '办房产证',
      outcome: '拿到房产证',
      nextAction: { content: '拿户口本照片', scheduledAt: T }
    })
    const second = await store.addNextAction(project.id, {
      content: '拍户主照片',
      scheduledAt: T + 3600_000
    })
    const first = store.getProjectOpenItems(project.id)[0]

    const firstResult = await store.completeItem(first.id)
    expect(firstResult).toEqual({ needsFollowUp: false, projectId: null })
    expect(store.pendingFollowUpProjects).toHaveLength(0)
    expect(store.getProjectOpenItems(project.id).map((i) => i.id)).toEqual([second.id])

    const lastResult = await store.completeItem(second.id)
    expect(lastResult).toEqual({ needsFollowUp: true, projectId: project.id })
    expect(store.pendingFollowUpProjects.map((p) => p.id)).toEqual([project.id])
  })

  it('添加下一步校验必填项，缺一不写库', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })

    await expect(store.addNextAction(project.id, { content: ' ', scheduledAt: T })).rejects.toThrow(
      '请填写下一个具体动作'
    )
    await expect(
      store.addNextAction(project.id, { content: '准备资料', scheduledAt: null as never })
    ).rejects.toThrow('请为下一个动作选择时间')
    expect(store.getProjectOpenItems(project.id)).toHaveLength(1)
    expect(db.rows('items')).toHaveLength(1)
  })

  it('给停滞项目添加下一步：清除 stalledSince 并落库', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })
    await store.completeItem(store.getProjectOpenItems(project.id)[0].id)
    await store.markProjectStalled(project.id)
    expect(store.getProject(project.id)?.stalledSince).toBeTypeOf('number')

    const item = await store.addNextAction(project.id, {
      content: '先问清楚流程',
      scheduledAt: T
    })
    expect(store.getProject(project.id)).toMatchObject({ stalledSince: null })
    expect(db.rows('projects')[0]).toMatchObject({ stalled_since: null })
    expect(store.getProjectOpenItems(project.id).map((i) => i.id)).toEqual([item.id])
    expect(store.pendingFollowUpProjects).toHaveLength(0)
  })

  it('停滞项目追加下一步时清理停滞失败：回滚新条目，项目仍停滞', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })
    await store.completeItem(store.getProjectOpenItems(project.id)[0].id)
    await store.markProjectStalled(project.id)
    const stalledSince = store.getProject(project.id)!.stalledSince

    db.tableErrors.projects = { code: '42501', message: 'permission denied' }
    await expect(
      store.addNextAction(project.id, { content: '准备资料', scheduledAt: T })
    ).rejects.toThrow('没有权限操作这条云端数据')

    expect(store.getProject(project.id)?.stalledSince).toBe(stalledSince)
    expect(db.rows('projects')[0].stalled_since).toBe(stalledSince)
    expect(store.getProjectOpenItems(project.id)).toHaveLength(0)
    expect(db.rows('items').filter((r) => r.project_id === project.id && r.status === 'actionable')).toHaveLength(0)
  })

  it('新建条目写库失败：不改项目与内存', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })

    db.tableErrors.items = { code: '42501', message: 'permission denied' }
    await expect(
      store.addNextAction(project.id, { content: '准备资料', scheduledAt: T })
    ).rejects.toThrow('没有权限操作这条云端数据')

    expect(store.getProjectOpenItems(project.id)).toHaveLength(1)
    expect(db.rows('items')).toHaveLength(1)
  })
})

describe('完成下一步的追问（6.8）', () => {
  const setupProject = async (store: ReturnType<typeof useItemStore>) => {
    const project = await store.createProject({
      title: '换房',
      outcome: '拿到房产证',
      nextAction: { content: '约中介看房', scheduledAt: T }
    })
    const nextItem = store.getProjectOpenItems(project.id)[0]
    return { project, nextItem }
  }

  it('完成项目最后一条下一步：返回 needsFollowUp 并进入待追问列表', async () => {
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

  it('追问时填写下一个动作：新增一条下一步并恢复推进', async () => {
    const store = useItemStore()
    const { project, nextItem } = await setupProject(store)
    await store.completeItem(nextItem.id)

    await expect(
      store.addNextAction(project.id, { content: ' ', scheduledAt: T })
    ).rejects.toThrow('请填写下一个具体动作')
    await expect(
      store.addNextAction(project.id, { content: '准备资料', scheduledAt: null as never })
    ).rejects.toThrow('请为下一个动作选择时间')

    const created = await store.addNextAction(project.id, {
      content: '准备贷款资料',
      scheduledAt: T + 3600_000
    })
    expect(store.getProject(project.id)).toMatchObject({
      stalledSince: null,
      archived: false
    })
    expect(created).toMatchObject({
      status: 'actionable',
      projectId: project.id,
      scheduledAt: T + 3600_000
    })
    expect(store.pendingFollowUpProjects).toHaveLength(0)
    expect(store.getItem(nextItem.id)).toMatchObject({ status: 'done', projectId: project.id })
  })

  it('项目已完成：归档、记录完成时间、清空停滞', async () => {
    const store = useItemStore()
    const { project, nextItem } = await setupProject(store)
    await store.completeItem(nextItem.id)

    await store.completeProject(project.id)
    expect(store.getProject(project.id)).toMatchObject({
      archived: true,
      stalledSince: null,
      completedAt: expect.any(Number)
    })
    expect(db.rows('projects')[0]).toMatchObject({ archived: true })
    expect(store.pendingFollowUpProjects).toHaveLength(0)
    expect(store.getItem(nextItem.id)?.status).toBe('done')
  })

  it('项目还有未完成下一步时不能直接完成或停滞', async () => {
    const store = useItemStore()
    const { project } = await setupProject(store)
    await expect(store.completeProject(project.id)).rejects.toThrow(
      '请先完成项目里的下一步事项'
    )
    await expect(store.markProjectStalled(project.id)).rejects.toThrow(
      '请先完成项目里的下一步事项'
    )
  })

  it('暂时想不出：标记停滞并记录 stalledSince', async () => {
    const store = useItemStore()
    const { project, nextItem } = await setupProject(store)
    await store.completeItem(nextItem.id)

    const before = Date.now()
    await store.markProjectStalled(project.id)
    const updated = store.getProject(project.id)!
    expect(updated.stalledSince).toBeGreaterThanOrEqual(before)
    expect(updated.archived).toBe(false)
    expect(db.rows('projects')[0]).toMatchObject({
      stalled_since: updated.stalledSince
    })
    expect(store.pendingFollowUpProjects).toHaveLength(0)
    expect(store.getItem(nextItem.id)).toMatchObject({ status: 'done', projectId: project.id })
  })

  it('停滞项目补上下一步后 stalledSince 清空', async () => {
    const store = useItemStore()
    const { project, nextItem } = await setupProject(store)
    await store.completeItem(nextItem.id)
    await store.markProjectStalled(project.id)

    const item = await store.addNextAction(project.id, {
      content: '先问清楚流程',
      scheduledAt: T
    })
    expect(store.getProject(project.id)).toMatchObject({ stalledSince: null })
    expect(store.getProjectOpenItems(project.id).map((i) => i.id)).toEqual([item.id])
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

  it('项目里委派的下一步完成时同样触发项目追问', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '装修',
      outcome: '入住',
      nextAction: { content: '等师傅报价', scheduledAt: T }
    })
    const nextItem = store.getProjectOpenItems(project.id)[0]
    await store.updateItem(nextItem.id, { content: '等师傅报价' })
    await store.delegateItem(nextItem.id, '王师傅', T + 1000)
    expect(store.getProjectOpenItems(project.id).map((i) => i.id)).toEqual([nextItem.id])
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

  it('把单步事项归入停滞项目：成为该项目下一步并清空停滞', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })
    await store.completeItem(store.getProjectOpenItems(project.id)[0].id)
    await store.markProjectStalled(project.id)

    const item = await store.captureToInbox('问贷款')
    await store.scheduleItem(item.id, T + 1000)
    await store.updateItem(item.id, { projectId: project.id })

    expect(store.getItem(item.id)).toMatchObject({ projectId: project.id })
    expect(store.getProject(project.id)).toMatchObject({ stalledSince: null })
    expect(db.rows('projects')[0]).toMatchObject({ stalled_since: null })
    expect(store.getProjectOpenItems(project.id).map((i) => i.id)).toEqual([item.id])
  })

  it('目标项目已有未完成下一步时仍可归入（多个下一步）', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })
    const item = await store.captureToInbox('问贷款')
    await store.scheduleItem(item.id, T + 1000)

    await store.updateItem(item.id, { projectId: project.id })
    expect(store.getItem(item.id)?.projectId).toBe(project.id)
    expect(store.getProjectOpenItems(project.id)).toHaveLength(2)
  })

  it('把项目最后一条下一步移出项目：旧项目立即进入停滞', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })
    const nextItem = store.getProjectOpenItems(project.id)[0]

    await store.updateItem(nextItem.id, { projectId: null })

    expect(store.getProject(project.id)?.stalledSince).toBeTypeOf('number')
    expect(store.getProjectOpenItems(project.id)).toHaveLength(0)
    expect(store.getItem(nextItem.id)?.projectId).toBeNull()
    expect(typeof db.rows('projects')[0].stalled_since).toBe('number')
  })

  it('项目还有别的下一步时，移走其中一条不会让项目停滞', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })
    await store.addNextAction(project.id, { content: '问贷款', scheduledAt: T + 1000 })
    const first = store.getProjectOpenItems(project.id)[0]

    await store.updateItem(first.id, { projectId: null })

    expect(store.getProject(project.id)?.stalledSince).toBeNull()
    expect(store.getProjectOpenItems(project.id)).toHaveLength(1)
    expect(db.rows('projects')[0].stalled_since).toBeNull()
  })

  it('把下一步从一个项目转到另一个项目：旧项目停滞、新项目接收', async () => {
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

    const aNext = store.getProjectOpenItems(p1.id)[0]
    const bFirst = store.getProjectOpenItems(p2.id)[0]
    await store.updateItem(aNext.id, { projectId: p2.id })

    expect(store.getProject(p1.id)?.stalledSince).toBeTypeOf('number')
    expect(store.getProjectOpenItems(p1.id)).toHaveLength(0)
    const p2Open = store.getProjectOpenItems(p2.id).map((i) => i.id)
    expect(p2Open).toHaveLength(2)
    expect(p2Open).toEqual(expect.arrayContaining([bFirst.id, aNext.id]))
    expect(store.getProject(p2.id)?.stalledSince).toBeNull()
  })

  it('归属更新失败：回滚项目改动，内存不变', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })
    await store.completeItem(store.getProjectOpenItems(project.id)[0].id)
    await store.markProjectStalled(project.id)
    const stalledSince = store.getProject(project.id)!.stalledSince

    const item = await store.captureToInbox('问贷款')
    await store.scheduleItem(item.id, T + 1000)

    db.tableErrors.items = { code: '42501', message: 'permission denied' }
    await expect(store.updateItem(item.id, { projectId: project.id })).rejects.toThrow(
      '没有权限操作这条云端数据'
    )

    expect(store.getProject(project.id)?.stalledSince).toBe(stalledSince)
    expect(db.rows('projects')[0].stalled_since).toBe(stalledSince)
    expect(store.getItem(item.id)?.projectId).toBeNull()
  })

  it('把项目里最后一条下一步移到以后再说：项目停滞、条目清空归属', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })
    const nextItem = store.getProjectOpenItems(project.id)[0]

    await store.moveToSomeday(nextItem.id)

    expect(store.getProject(project.id)?.stalledSince).toBeTypeOf('number')
    expect(db.rows('projects')[0].stalled_since).toBeTypeOf('number')
    expect(store.getItem(nextItem.id)).toMatchObject({ status: 'someday', projectId: null })
  })
})

describe('取消完成（撤销事项的完成状态）', () => {
  it('普通事项恢复为 actionable，保留原计划时间并清空完成时间', async () => {
    const store = useItemStore()
    const item = await store.captureToInbox('寄快递')
    await store.scheduleItem(item.id, T)
    await store.completeItem(item.id)
    expect(store.getItem(item.id)?.status).toBe('done')

    await store.uncompleteItem(item.id)

    expect(store.getItem(item.id)).toMatchObject({
      status: 'actionable',
      completedAt: null,
      scheduledAt: T
    })
    expect(db.rows('items')[0]).toMatchObject({
      status: 'actionable',
      completed_at: null,
      scheduled_at: T
    })
  })

  it('委派事项恢复为 waiting；从收件箱直接完成的恢复回 inbox', async () => {
    const store = useItemStore()
    const waiting = await store.captureToInbox('等张三的材料')
    await store.delegateItem(waiting.id, '张三', T)
    await store.completeItem(waiting.id)
    await store.uncompleteItem(waiting.id)
    expect(store.getItem(waiting.id)).toMatchObject({
      status: 'waiting',
      waitingFor: '张三',
      followUpAt: T,
      completedAt: null
    })

    const inboxDone = await store.captureToInbox('回一条消息')
    await store.completeItem(inboxDone.id)
    await store.uncompleteItem(inboxDone.id)
    const restored = store.getItem(inboxDone.id)!
    expect(restored.status).toBe('inbox')
    expect(restored.completedAt).toBeNull()
    expect(restored.scheduledAt).toBeNull()
    expect(db.rows('items').find((r) => r.id === inboxDone.id)).toMatchObject({
      status: 'inbox',
      completed_at: null,
      scheduled_at: null
    })
    expect(store.inboxItems.map((i) => i.id)).toEqual([inboxDone.id])
  })

  it('取消完成会清除项目停滞；已归档项目会重新打开', async () => {
    const store = useItemStore()
    const project = await store.createProject({
      title: '办房产证',
      outcome: '拿到房产证',
      nextAction: { content: '拿户口本照片', scheduledAt: T }
    })
    const item = store.getProjectOpenItems(project.id)[0]

    await store.completeItem(item.id)
    await store.markProjectStalled(project.id)
    await store.uncompleteItem(item.id)
    expect(store.getProject(project.id)?.stalledSince).toBeNull()
    expect(db.rows('projects')[0].stalled_since).toBeNull()
    expect(store.getProjectOpenItems(project.id).map((i) => i.id)).toEqual([item.id])

    await store.completeItem(item.id)
    await store.completeProject(project.id)
    expect(store.getProject(project.id)?.archived).toBe(true)

    await store.uncompleteItem(item.id)
    expect(store.getProject(project.id)).toMatchObject({
      archived: false,
      completedAt: null,
      stalledSince: null
    })
    expect(db.rows('projects')[0]).toMatchObject({
      archived: false,
      completed_at: null,
      stalled_since: null
    })
  })

  it('非已完成事项拒绝取消完成；写库失败时回滚项目改动', async () => {
    const store = useItemStore()
    const item = await store.captureToInbox('还没做')
    await store.scheduleItem(item.id, T)
    await expect(store.uncompleteItem(item.id)).rejects.toThrow('只有已完成的事项可以取消完成')

    const project = await store.createProject({
      title: '换房',
      outcome: '拿证',
      nextAction: { content: '看房', scheduledAt: T }
    })
    const nextItem = store.getProjectOpenItems(project.id)[0]
    await store.completeItem(nextItem.id)
    await store.completeProject(project.id)

    db.tableErrors.items = { code: '42501', message: 'permission denied' }
    await expect(store.uncompleteItem(nextItem.id)).rejects.toThrow('没有权限操作这条云端数据')
    expect(store.getProject(project.id)).toMatchObject({ archived: true })
    expect(store.getItem(nextItem.id)?.status).toBe('done')
    expect(db.rows('projects')[0].archived).toBe(true)
  })
})

describe('结束项目（完成了 / 不做了）', () => {
  const projectInDb = () => db.rows('projects').find((r) => r.id === 'p1')!
  const itemInDb = (id: string) => db.rows('items').find((r) => r.id === id)!

  /** 一个推进中的项目：两条没做的下一步 + 一条已完成 */
  const loadActiveProject = async (projectOverrides: Record<string, unknown> = {}) => {
    db.seed('projects', projectRow(projectOverrides))
    db.seed('items', [
      itemRow({ id: 'a', project_id: 'p1', content: '约中介' }),
      itemRow({
        id: 'b',
        project_id: 'p1',
        content: '等银行回复',
        status: 'waiting',
        scheduled_at: null,
        waiting_for: '银行',
        follow_up_at: T + 1000
      }),
      itemRow({ id: 'd', project_id: 'p1', status: 'done', completed_at: T - 100 })
    ])
    const store = useItemStore()
    await store.loadFromCloud()
    return store
  }

  it('完成了：还有下一步也能结束，没做的一并删除；不写 ended_reason（老表也能用）', async () => {
    const store = await loadActiveProject()
    await store.endProject('p1', 'done')

    const project = store.getProject('p1')!
    expect(project).toMatchObject({ archived: true, stalledSince: null, endedReason: null })
    expect(project.completedAt).toBeTypeOf('number')
    expect(store.getProjectOpenItems('p1')).toHaveLength(0)
    expect(itemInDb('a').status).toBe('dropped')
    expect(itemInDb('b').status).toBe('dropped')
    // 已完成的历史不动
    expect(itemInDb('d').status).toBe('done')
    const projectWrite = db.calls.find((c) => c.table === 'projects' && c.op === 'update')
    expect(projectWrite?.payload).not.toHaveProperty('ended_reason')
    // 结束后不会被当成「待追问」或停滞
    expect(store.pendingFollowUpProjects).toHaveLength(0)
  })

  it('不做了：记下放弃；没做的下一步可以移到以后再说', async () => {
    const store = await loadActiveProject()
    await store.endProject('p1', 'dropped', 'someday')

    expect(store.getProject('p1')).toMatchObject({ archived: true, endedReason: 'dropped' })
    expect(projectInDb()).toMatchObject({ archived: true, ended_reason: 'dropped' })
    for (const id of ['a', 'b']) {
      expect(itemInDb(id)).toMatchObject({
        status: 'someday',
        project_id: null,
        scheduled_at: null,
        waiting_for: null,
        follow_up_at: null
      })
    }
    expect(store.somedayItems.map((item) => item.id).sort()).toEqual(['a', 'b'])
  })

  it('停滞中的项目可以直接结束，停滞清掉', async () => {
    db.seed('projects', projectRow({ stalled_since: T - 5000 }))
    const store = useItemStore()
    await store.loadFromCloud()
    await store.endProject('p1', 'dropped')
    expect(projectInDb()).toMatchObject({ archived: true, stalled_since: null })
  })

  it('已经结束的项目不能再结束', async () => {
    const store = await loadActiveProject({ archived: true, completed_at: T })
    await expect(store.endProject('p1', 'done')).rejects.toThrow('项目已经结束了')
  })

  it('改到一半失败：项目和已改的事项都恢复原样', async () => {
    const store = await loadActiveProject()
    // 第二条事项写库时失败
    const from = db.from
    let itemUpdates = 0
    db.from = ((table: string) => {
      const builder = from(table)
      if (table === 'items') {
        const update = builder.update
        builder.update = (patch: Record<string, unknown>) => {
          itemUpdates += 1
          if (itemUpdates === 2) db.nextError = { code: 'XX000', message: 'boom' }
          return update(patch)
        }
      }
      return builder
    }) as typeof db.from

    await expect(store.endProject('p1', 'dropped')).rejects.toThrow()
    expect(projectInDb()).toMatchObject({ archived: false, ended_reason: null })
    expect(itemInDb('a')).toMatchObject({ status: 'actionable', project_id: 'p1' })
    expect(itemInDb('b')).toMatchObject({ status: 'waiting', waiting_for: '银行' })
    expect(store.getProject('p1')).toMatchObject({ archived: false, endedReason: null })
    expect(store.getProjectOpenItems('p1')).toHaveLength(2)
  })

  it('云端还没加 ended_reason 字段：「不做了」给出明确提示，什么都不改', async () => {
    const store = await loadActiveProject()
    db.nextError = {
      code: 'PGRST204',
      message: "Could not find the 'ended_reason' column of 'projects' in the schema cache"
    }
    await expect(store.endProject('p1', 'dropped')).rejects.toThrow(ENDED_REASON_MISSING)
    expect(store.getProject('p1')!.archived).toBe(false)
    expect(itemInDb('a').status).toBe('actionable')
  })

  it('重新打开：回到停滞等下一步，放弃标记清掉', async () => {
    const store = await loadActiveProject({
      archived: true,
      completed_at: T,
      ended_reason: 'dropped'
    })
    await store.reopenProject('p1')
    const project = store.getProject('p1')!
    expect(project).toMatchObject({ archived: false, completedAt: null, endedReason: null })
    expect(project.stalledSince).toBeTypeOf('number')
    expect(projectInDb()).toMatchObject({ archived: false, ended_reason: null })
    await expect(store.reopenProject('p1')).rejects.toThrow('项目还没结束')
  })

  it('重新打开完成的项目不写 ended_reason（老表也能用）', async () => {
    const store = await loadActiveProject({ archived: true, completed_at: T })
    await store.reopenProject('p1')
    const write = db.calls.filter((c) => c.table === 'projects' && c.op === 'update').at(-1)
    expect(write?.payload).not.toHaveProperty('ended_reason')
  })

  it('撤销放弃项目里某条已完成的事项：项目重新打开，不再算放弃', async () => {
    const store = await loadActiveProject({
      archived: true,
      completed_at: T,
      ended_reason: 'dropped'
    })
    await store.uncompleteItem('d')
    expect(store.getProject('p1')).toMatchObject({ archived: false, endedReason: null })
    expect(projectInDb()).toMatchObject({ archived: false, ended_reason: null })
  })
})

describe('不做了 / 以后再说 可以撤销', () => {
  const itemInDb = (id: string) => db.rows('items').find((r) => r.id === id)!
  const projectInDb = () => db.rows('projects').find((r) => r.id === 'p1')!

  it('不做了：撤销后回到日程原来的时间', async () => {
    db.seed('items', itemRow({ id: 'a', scheduled_at: T, is_hard_time: true }))
    const store = useItemStore()
    await store.loadFromCloud()

    const undo = await store.dropItem('a')
    expect(itemInDb('a').status).toBe('dropped')

    await store.undoItemChange(undo)
    expect(itemInDb('a')).toMatchObject({ status: 'actionable', scheduled_at: T, is_hard_time: true })
    expect(store.getItem('a')).toMatchObject({ status: 'actionable', scheduledAt: T })
  })

  it('项目最后一条下一步移到以后再说会让项目停滞；撤销后回到项目、停滞也撤掉', async () => {
    db.seed('projects', projectRow())
    db.seed('items', itemRow({ id: 'a', project_id: 'p1' }))
    const store = useItemStore()
    await store.loadFromCloud()

    const undo = await store.moveToSomeday('a')
    expect(projectInDb().stalled_since).toBeTypeOf('number')
    expect(itemInDb('a')).toMatchObject({ status: 'someday', project_id: null })

    await store.undoItemChange(undo)
    expect(itemInDb('a')).toMatchObject({ status: 'actionable', project_id: 'p1', scheduled_at: T })
    expect(projectInDb().stalled_since).toBeNull()
    expect(store.getProject('p1')!.stalledSince).toBeNull()
  })

  it('项目已经结束了就不再放回去', async () => {
    db.seed('projects', projectRow())
    db.seed('items', [itemRow({ id: 'a', project_id: 'p1' })])
    const store = useItemStore()
    await store.loadFromCloud()
    const undo = await store.dropItem('a')
    await store.endProject('p1', 'done')
    await expect(store.undoItemChange(undo)).rejects.toThrow('所属项目已经结束')
    expect(itemInDb('a').status).toBe('dropped')
  })

  it('撤销时恢复项目失败：事项也退回去，两边一致', async () => {
    db.seed('projects', projectRow())
    db.seed('items', itemRow({ id: 'a', project_id: 'p1' }))
    const store = useItemStore()
    await store.loadFromCloud()
    const undo = await store.dropItem('a')

    db.tableErrors.projects = { code: 'XX000', message: 'boom' }
    await expect(store.undoItemChange(undo)).rejects.toThrow()
    expect(itemInDb('a').status).toBe('dropped')
    expect(store.getItem('a')!.status).toBe('dropped')
  })
})
