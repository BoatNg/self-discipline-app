import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { Item, Project, ProjectEnding } from '@/types'
import {
  deleteItemRow,
  deleteProjectRow,
  fetchItemCloudData,
  insertItem,
  insertProject,
  updateItemRow,
  updateProjectRow,
  type ItemPatch,
  type ProjectPatch
} from '@/services/cloudData'

/** 生成只含数字的实体 ID（与 useUrgeStore 保持一致） */
function createEntityId(): string {
  return `${Date.now()}${Math.floor(Math.random() * 900 + 100)}`
}

function requireText(value: string | null | undefined, message: string): string {
  const text = (value ?? '').trim()
  if (!text) throw new Error(message)
  return text
}

function requireTime(value: number | null | undefined, message: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(message)
  return value
}

/** 项目里「未完成的下一步」= 归属该项目且状态为 actionable / waiting 的条目 */
function isOpenItem(item: Item): boolean {
  return item.status === 'actionable' || item.status === 'waiting'
}

/** 排序用到期时间：委派看跟进时间，普通看计划时间 */
function dueTimeOf(item: Item): number {
  if (item.status === 'waiting')
    return item.followUpAt ?? item.scheduledAt ?? Number.MAX_SAFE_INTEGER
  return item.scheduledAt ?? Number.MAX_SAFE_INTEGER
}

export interface NextActionInput {
  content: string
  scheduledAt: number
  isHardTime?: boolean
}

export interface ProjectInput {
  title: string
  outcome: string
  nextAction: NextActionInput
}

export interface ItemEditPatch {
  content?: string
  scheduledAt?: number | null
  isHardTime?: boolean
  projectId?: string | null
  waitingFor?: string | null
  followUpAt?: number | null
}

/** 结束项目时，还没做的下一步去哪：一并删掉，或移到以后再说 */
export type LeftoverPlan = 'drop' | 'someday'

/** 移到以后再说：脱离项目、清掉时间与委派 */
function somedayPatch(): ItemPatch {
  return {
    status: 'someday',
    projectId: null,
    scheduledAt: null,
    isHardTime: false,
    waitingFor: null,
    followUpAt: null,
    completedAt: null
  }
}

/** 回滚用：把事项在云端恢复成内存里的样子 */
function itemSnapshot(item: Item): ItemPatch {
  return {
    status: item.status,
    projectId: item.projectId,
    scheduledAt: item.scheduledAt,
    isHardTime: item.isHardTime,
    waitingFor: item.waitingFor,
    followUpAt: item.followUpAt,
    completedAt: item.completedAt
  }
}

/** 撤销「不做了 / 以后再说」用：事项原来的样子，以及这次顺带让哪个项目停滞了 */
export interface ItemUndo {
  itemId: string
  snapshot: ItemPatch
  stalledProject: { projectId: string; prev: number | null } | null
}

export interface CompleteResult {
  needsFollowUp: boolean
  projectId: string | null
}

/**
 * 事项管理域（v2.0.0）：
 * - 纯云端：所有写操作先落库成功再改内存，失败不污染状态
 * - 与 Task / CheckInRecord / UrgeLog 完全隔离，不参与习惯统计
 * - 在 store 层强制 5.1 不变量（完成的样子非空、任务区必带时间、委派必有跟进时间、
 *   项目可有多个未完成的下一步事项、失去全部下一步即停滞且 stalledSince 必须可见）
 */
export const useItemStore = defineStore('items', () => {
  const projects = ref<Project[]>([])
  const items = ref<Item[]>([])

  const loaded = ref(false)
  const loading = ref(false)
  const loadingError = ref<string | null>(null)

  // ============ 派生数据 ============

  const inboxItems = computed(() =>
    items.value.filter((item) => item.status === 'inbox').sort((a, b) => a.createdAt - b.createdAt)
  )

  const inboxCount = computed(() => inboxItems.value.length)

  const somedayItems = computed(() =>
    items.value
      .filter((item) => item.status === 'someday')
      .sort((a, b) => b.createdAt - a.createdAt)
  )

  const somedayCount = computed(() => somedayItems.value.length)

  /**
   * 已完成最后一条下一步、但尚未回答「接下来做什么」的项目。
   * 正常流程下完成时立即弹追问；万一中途刷新/离开，回到页面仍会继续追问，不会静默跳过。
   */
  const pendingFollowUpProjects = computed(() => {
    return projects.value.filter((project) => {
      if (project.archived || project.stalledSince !== null) return false
      return !items.value.some((item) => item.projectId === project.id && isOpenItem(item))
    })
  })

  function getItem(id: string): Item | undefined {
    return items.value.find((item) => item.id === id)
  }

  function getProject(id: string): Project | undefined {
    return projects.value.find((project) => project.id === id)
  }

  /** 某个项目当前所有未完成的下一步事项，按到期时间升序 */
  function getProjectOpenItems(projectId: string): Item[] {
    return items.value
      .filter((item) => item.projectId === projectId && isOpenItem(item))
      .sort((a, b) => dueTimeOf(a) - dueTimeOf(b) || a.createdAt - b.createdAt)
  }

  // ============ 云端加载 / 重置 ============

  async function loadFromCloud() {
    loading.value = true
    loadingError.value = null
    try {
      const data = await fetchItemCloudData()
      projects.value = data.projects
      items.value = data.items
      loaded.value = true
    } catch (err) {
      loadingError.value = (err as Error).message || '加载事项失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  function reset() {
    projects.value = []
    items.value = []
    loaded.value = false
    loading.value = false
    loadingError.value = null
  }

  // ============ 捕获 ============

  async function captureToInbox(rawContent: string): Promise<Item> {
    const content = requireText(rawContent, '写点什么再加入收件箱')
    const item: Item = {
      id: createEntityId(),
      content,
      status: 'inbox',
      projectId: null,
      scheduledAt: null,
      isHardTime: false,
      waitingFor: null,
      followUpAt: null,
      createdAt: Date.now(),
      completedAt: null
    }
    await insertItem(item)
    items.value.push(item)
    return item
  }

  // ============ 收件箱 / 以后再说 的轻量处理 ============

  /**
   * 条目离开项目前：如果它是项目最后一条未完成事项，项目立即进入停滞。
   * 返回需要同步写库的停滞变更；失败时由调用方回滚。
   */
  function pendingProjectStallAfterRemoval(
    item: Item
  ): { project: Project; prev: number | null } | null {
    if (!item.projectId || !isOpenItem(item)) return null
    const project = getProject(item.projectId)
    if (!project || project.archived) return null
    const remains = items.value.some(
      (other) => other.id !== item.id && other.projectId === project.id && isOpenItem(other)
    )
    if (remains) return null
    return { project, prev: project.stalledSince }
  }

  async function dropItem(id: string): Promise<ItemUndo> {
    const item = getItem(id)
    if (!item) throw new Error('事项不存在')
    const snapshot = itemSnapshot(item)
    const stallChange = pendingProjectStallAfterRemoval(item)
    const stalledSince = Date.now()
    if (stallChange) {
      await updateProjectRow(stallChange.project.id, { stalledSince })
    }
    try {
      await updateItemRow(id, { status: 'dropped' })
    } catch (err) {
      if (stallChange) {
        await updateProjectRow(stallChange.project.id, {
          stalledSince: stallChange.prev
        }).catch(() => undefined)
      }
      throw err
    }
    if (stallChange) stallChange.project.stalledSince = stalledSince
    item.status = 'dropped'
    return undoOf(id, snapshot, stallChange)
  }

  async function moveToSomeday(id: string): Promise<ItemUndo> {
    const item = getItem(id)
    if (!item) throw new Error('事项不存在')
    if (item.status === 'done' || item.status === 'dropped') {
      throw new Error('这条已经不在待处理列表里了')
    }
    const snapshot = itemSnapshot(item)
    const stallChange = pendingProjectStallAfterRemoval(item)
    const stalledSince = Date.now()
    if (stallChange) {
      await updateProjectRow(stallChange.project.id, { stalledSince })
    }
    const patch = somedayPatch()
    try {
      await updateItemRow(id, patch)
    } catch (err) {
      if (stallChange) {
        await updateProjectRow(stallChange.project.id, {
          stalledSince: stallChange.prev
        }).catch(() => undefined)
      }
      throw err
    }
    if (stallChange) stallChange.project.stalledSince = stalledSince
    item.status = 'someday'
    item.projectId = null
    item.scheduledAt = null
    item.isHardTime = false
    item.waitingFor = null
    item.followUpAt = null
    item.completedAt = null
    return undoOf(id, snapshot, stallChange)
  }

  function undoOf(
    itemId: string,
    snapshot: ItemPatch,
    stallChange: { project: Project; prev: number | null } | null
  ): ItemUndo {
    return {
      itemId,
      snapshot,
      stalledProject: stallChange
        ? { projectId: stallChange.project.id, prev: stallChange.prev }
        : null
    }
  }

  /**
   * 撤销「不做了 / 以后再说」：事项回到原来的位置；
   * 如果那次操作让项目停滞了，停滞也一并撤掉。所属项目已经结束时不再放回去。
   */
  async function undoItemChange(undo: ItemUndo): Promise<void> {
    const item = getItem(undo.itemId)
    if (!item) throw new Error('事项不存在')
    if (undo.snapshot.projectId) {
      const owner = getProject(undo.snapshot.projectId)
      if (!owner || owner.archived) throw new Error('所属项目已经结束，没法撤销了')
    }
    const project = undo.stalledProject ? getProject(undo.stalledProject.projectId) : undefined
    const current = itemSnapshot(item)

    await updateItemRow(item.id, undo.snapshot)
    if (project && undo.stalledProject) {
      try {
        await updateProjectRow(project.id, { stalledSince: undo.stalledProject.prev })
      } catch (err) {
        await updateItemRow(item.id, current).catch(() => undefined)
        throw err
      }
      project.stalledSince = undo.stalledProject.prev
    }
    Object.assign(item, undo.snapshot)
  }

  /** 定个时间 → actionable（进入日程） */
  async function scheduleItem(
    id: string,
    scheduledAt: number,
    options: { isHardTime?: boolean } = {}
  ): Promise<void> {
    const item = getItem(id)
    if (!item) throw new Error('事项不存在')
    if (item.status === 'done' || item.status === 'dropped') {
      throw new Error('这条已经不在待处理列表里了')
    }
    const time = requireTime(scheduledAt, '请选择计划时间')
    const isHardTime = options.isHardTime ?? false
    const patch: ItemPatch = {
      status: 'actionable',
      scheduledAt: time,
      isHardTime,
      waitingFor: null,
      followUpAt: null,
      completedAt: null
    }
    await updateItemRow(id, patch)
    item.status = 'actionable'
    item.scheduledAt = time
    item.isHardTime = isHardTime
    item.waitingFor = null
    item.followUpAt = null
    item.completedAt = null
  }

  /** 委派出去 → waiting（跟进人 + 跟进时间必填） */
  async function delegateItem(id: string, waitingFor: string, followUpAt: number): Promise<void> {
    const item = getItem(id)
    if (!item) throw new Error('事项不存在')
    if (item.status === 'done' || item.status === 'dropped') {
      throw new Error('这条已经不在待处理列表里了')
    }
    const person = requireText(waitingFor, '请填写跟进对象')
    const time = requireTime(followUpAt, '请选择跟进时间')
    const patch: ItemPatch = {
      status: 'waiting',
      waitingFor: person,
      followUpAt: time,
      scheduledAt: null,
      isHardTime: false,
      completedAt: null
    }
    await updateItemRow(id, patch)
    item.status = 'waiting'
    item.waitingFor = person
    item.followUpAt = time
    item.scheduledAt = null
    item.isHardTime = false
    item.completedAt = null
  }

  /** 委派到点检查后：对方还没好 → 设新的跟进时间 */
  async function rescheduleWaiting(id: string, followUpAt: number): Promise<void> {
    const item = getItem(id)
    if (!item) throw new Error('事项不存在')
    if (item.status !== 'waiting') throw new Error('只有委派事项可以改跟进时间')
    const time = requireTime(followUpAt, '请选择新的跟进时间')
    await updateItemRow(id, { followUpAt: time })
    item.followUpAt = time
  }

  /**
   * 完成一条事项。
   * 若它是所属项目最后一条未完成的下一步，返回 needsFollowUp=true，
   * 由界面立即弹出追问（填下一个动作 / 项目已完成 / 标记停滞）；
   * 项目里还有别的下一步时不打断，直接继续推进。
   */
  async function completeItem(id: string): Promise<CompleteResult> {
    const item = getItem(id)
    if (!item) throw new Error('事项不存在')
    if (item.status !== 'actionable' && item.status !== 'waiting' && item.status !== 'inbox') {
      throw new Error('这条事项当前不能完成')
    }
    const completedAt = Date.now()
    await updateItemRow(id, { status: 'done', completedAt })
    item.status = 'done'
    item.completedAt = completedAt

    const project = item.projectId ? getProject(item.projectId) : undefined
    if (!project || project.archived) {
      return { needsFollowUp: false, projectId: null }
    }
    const remaining = getProjectOpenItems(project.id)
    const needsFollowUp = remaining.length === 0
    return { needsFollowUp, projectId: needsFollowUp ? project.id : null }
  }

  /**
   * 取消完成：把已完成事项恢复到未完成（待办）状态。
   * - 原来在等别人（waitingFor + followUpAt 都在）→ 恢复 waiting；
   *   从收件箱直接完成的（无计划时间、无项目）→ 回到 inbox；其余 → 恢复 actionable
   * - 没有计划时间的 actionable → 用完成时间兜底，保证回到同一天记录
   * - 所属项目若已归档 → 重新打开；已停滞 → 清除停滞
   */
  async function uncompleteItem(id: string): Promise<void> {
    const item = getItem(id)
    if (!item) throw new Error('事项不存在')
    if (item.status !== 'done') throw new Error('只有已完成的事项可以取消完成')

    const hasWaiting = !!(item.waitingFor && item.followUpAt !== null)
    // 没有计划时间、也没有归属项目的已完成事项（两分钟内从收件箱完成）→ 回到收件箱
    const restoreInbox = !hasWaiting && item.projectId === null && item.scheduledAt === null
    const restoredStatus: 'waiting' | 'actionable' | 'inbox' = hasWaiting
      ? 'waiting'
      : restoreInbox
        ? 'inbox'
        : 'actionable'
    const restoredScheduledAt =
      restoredStatus === 'actionable'
        ? (item.scheduledAt ?? item.completedAt ?? Date.now())
        : item.scheduledAt

    const project = item.projectId ? getProject(item.projectId) : undefined
    let projectChange: {
      project: Project
      patch: ProjectPatch
      rollback: ProjectPatch
    } | null = null
    if (project) {
      const patch: ProjectPatch = {}
      if (project.archived) {
        patch.archived = false
        patch.completedAt = null
        patch.stalledSince = null
        // 放弃过的项目被「撤销完成」重新打开，也就不算放弃了
        if (project.endedReason !== null) patch.endedReason = null
      } else if (project.stalledSince !== null) {
        patch.stalledSince = null
      }
      if (Object.keys(patch).length > 0) {
        projectChange = {
          project,
          patch,
          rollback: {
            archived: project.archived,
            completedAt: project.completedAt,
            stalledSince: project.stalledSince,
            ...(patch.endedReason !== undefined ? { endedReason: project.endedReason } : {})
          }
        }
      }
    }

    if (projectChange) {
      await updateProjectRow(projectChange.project.id, projectChange.patch)
    }
    try {
      await updateItemRow(id, {
        status: restoredStatus,
        completedAt: null,
        scheduledAt: restoredScheduledAt
      })
    } catch (err) {
      if (projectChange) {
        await updateProjectRow(projectChange.project.id, projectChange.rollback).catch(
          () => undefined
        )
      }
      throw err
    }

    item.status = restoredStatus
    item.completedAt = null
    item.scheduledAt = restoredScheduledAt
    if (projectChange) {
      if (projectChange.patch.archived !== undefined) {
        projectChange.project.archived = projectChange.patch.archived
      }
      if (projectChange.patch.completedAt !== undefined) {
        projectChange.project.completedAt = projectChange.patch.completedAt
      }
      if (projectChange.patch.stalledSince !== undefined) {
        projectChange.project.stalledSince = projectChange.patch.stalledSince
      }
      if (projectChange.patch.endedReason !== undefined) {
        projectChange.project.endedReason = projectChange.patch.endedReason
      }
    }
  }

  // ============ 项目 ============

  /** 新建项目：完成的样子必填 + 下一个动作必填且带时间 */
  async function createProject(input: ProjectInput): Promise<Project> {
    const title = requireText(input.title, '请填写项目名称')
    const outcome = requireText(input.outcome, '请填写「这件事做到什么算完」')
    const content = requireText(input.nextAction?.content, '请填写下一个具体动作')
    const scheduledAt = requireTime(input.nextAction?.scheduledAt, '请为下一个动作选择时间')
    const now = Date.now()
    const projectId = createEntityId()
    const itemId = createEntityId()

    const item: Item = {
      id: itemId,
      content,
      status: 'actionable',
      projectId,
      scheduledAt,
      isHardTime: !!input.nextAction.isHardTime,
      waitingFor: null,
      followUpAt: null,
      createdAt: now,
      completedAt: null
    }
    const project: Project = {
      id: projectId,
      title,
      outcome,
      stalledSince: null,
      createdAt: now,
      completedAt: null,
      archived: false,
      endedReason: null
    }

    // 先插 Item 再插 Project：任一步失败都回滚，避免留下孤立条目 / 空项目
    await insertItem(item)
    try {
      await insertProject(project)
    } catch (err) {
      await deleteItemRow(itemId).catch(() => undefined)
      throw err
    }
    projects.value.push(project)
    items.value.push(item)
    return project
  }

  /**
   * 由已有条目（收件箱 / 以后再说）直接变成项目：
   * 该条目转为项目的 #next，不再留在原列表。
   */
  async function createProjectFromItem(itemId: string, input: ProjectInput): Promise<Project> {
    const item = getItem(itemId)
    if (!item) throw new Error('事项不存在')
    if (item.status !== 'inbox' && item.status !== 'someday') {
      throw new Error('只有收件箱或以后再说里的条目可以变成项目')
    }
    const title = requireText(input.title, '请填写项目名称')
    const outcome = requireText(input.outcome, '请填写「这件事做到什么算完」')
    const content = requireText(input.nextAction?.content, '请填写下一个具体动作')
    const scheduledAt = requireTime(input.nextAction?.scheduledAt, '请为下一个动作选择时间')
    const isHardTime = !!input.nextAction.isHardTime
    const projectId = createEntityId()
    const now = Date.now()

    const project: Project = {
      id: projectId,
      title,
      outcome,
      stalledSince: null,
      createdAt: now,
      completedAt: null,
      archived: false,
      endedReason: null
    }
    const itemPatch: ItemPatch = {
      content,
      status: 'actionable',
      projectId,
      scheduledAt,
      isHardTime,
      waitingFor: null,
      followUpAt: null,
      completedAt: null
    }

    await insertProject(project)
    try {
      await updateItemRow(itemId, itemPatch)
    } catch (err) {
      await deleteProjectRow(projectId).catch(() => undefined)
      throw err
    }
    projects.value.push(project)
    item.content = content
    item.status = 'actionable'
    item.projectId = projectId
    item.scheduledAt = scheduledAt
    item.isHardTime = isHardTime
    item.waitingFor = null
    item.followUpAt = null
    item.completedAt = null
    return project
  }

  /**
   * 给项目添加一条下一步事项（可多条，支持项目进行中或停滞时追加）。
   * 项目已有其他下一步时直接追加，不会打断推进；项目停滞时清空 stalledSince。
   */
  async function addNextAction(projectId: string, input: NextActionInput): Promise<Item> {
    const project = getProject(projectId)
    if (!project) throw new Error('项目不存在')
    if (project.archived) throw new Error('项目已完成归档')

    const content = requireText(input.content, '请填写下一个具体动作')
    const scheduledAt = requireTime(input.scheduledAt, '请为下一个动作选择时间')
    const item: Item = {
      id: createEntityId(),
      content,
      status: 'actionable',
      projectId,
      scheduledAt,
      isHardTime: !!input.isHardTime,
      waitingFor: null,
      followUpAt: null,
      createdAt: Date.now(),
      completedAt: null
    }

    await insertItem(item)
    const needClearStall = project.stalledSince !== null
    if (needClearStall) {
      try {
        await updateProjectRow(projectId, { stalledSince: null })
      } catch (err) {
        await deleteItemRow(item.id).catch(() => undefined)
        throw err
      }
    }
    items.value.push(item)
    if (needClearStall) project.stalledSince = null
    return item
  }

  /** 追问出口：项目已完成 → 归档，清空停滞 */
  /** 追问里的「项目已完成」：只在最后一条下一步做完后出现，所以要求已没有未完成事项 */
  async function completeProject(projectId: string): Promise<void> {
    if (getProjectOpenItems(projectId).length > 0) {
      throw new Error('请先完成项目里的下一步事项')
    }
    await endProject(projectId, 'done')
  }

  /**
   * 结束项目：完成了，或不做了。随时可以结束，包括停滞中、还有下一步没做的项目；
   * 没做的下一步按 leftover 一并删掉或移到以后再说。
   * 先改项目再逐条改事项，任一步失败都把已改的恢复原样。
   */
  async function endProject(
    projectId: string,
    ending: ProjectEnding,
    leftover: LeftoverPlan = 'drop'
  ): Promise<void> {
    const project = getProject(projectId)
    if (!project) throw new Error('项目不存在')
    if (project.archived) throw new Error('项目已经结束了')

    const openItems = getProjectOpenItems(projectId)
    const endedAt = Date.now()
    const patch: ProjectPatch = { archived: true, completedAt: endedAt, stalledSince: null }
    // 「完成」不写 ended_reason：云端还没加这一列时也能用
    if (ending === 'dropped') patch.endedReason = 'dropped'
    const rollback: ProjectPatch = {
      archived: false,
      completedAt: project.completedAt,
      stalledSince: project.stalledSince,
      ...(ending === 'dropped' ? { endedReason: null } : {})
    }

    await updateProjectRow(projectId, patch)
    const itemPatch: ItemPatch = leftover === 'someday' ? somedayPatch() : { status: 'dropped' }
    const changed: Item[] = []
    try {
      for (const item of openItems) {
        await updateItemRow(item.id, itemPatch)
        changed.push(item)
      }
    } catch (err) {
      for (const item of changed) {
        await updateItemRow(item.id, itemSnapshot(item)).catch(() => undefined)
      }
      await updateProjectRow(projectId, rollback).catch(() => undefined)
      throw err
    }

    for (const item of openItems) Object.assign(item, itemPatch)
    project.archived = true
    project.completedAt = endedAt
    project.stalledSince = null
    project.endedReason = ending === 'dropped' ? 'dropped' : null
  }

  /** 重新打开已结束的项目：先回到停滞，等用户添加下一步 */
  async function reopenProject(projectId: string): Promise<void> {
    const project = getProject(projectId)
    if (!project) throw new Error('项目不存在')
    if (!project.archived) throw new Error('项目还没结束')
    const stalledSince = Date.now()
    const patch: ProjectPatch = { archived: false, completedAt: null, stalledSince }
    if (project.endedReason !== null) patch.endedReason = null
    await updateProjectRow(projectId, patch)
    project.archived = false
    project.completedAt = null
    project.stalledSince = stalledSince
    project.endedReason = null
  }

  /** 追问出口：暂时想不出 / 在等别人 → 标记停滞，置顶等待回顾 */
  async function markProjectStalled(projectId: string): Promise<void> {
    const project = getProject(projectId)
    if (!project) throw new Error('项目不存在')
    if (project.archived) throw new Error('项目已完成归档')
    if (getProjectOpenItems(projectId).length > 0) {
      throw new Error('请先完成项目里的下一步事项')
    }
    const stalledSince = Date.now()
    await updateProjectRow(projectId, { stalledSince })
    project.stalledSince = stalledSince
  }

  // ============ 编辑日程条目 ============

  /**
   * 编辑日程中条目的内容 / 时间 / 归属。
   * 归属规则：一个项目可以同时有多条未完成的下一步；
   * 把项目里最后一条未完成事项移出时，旧项目立即进入停滞；
   * 把条目归入停滞项目时，清空该项目的停滞时间。
   */
  async function updateItem(id: string, patch: ItemEditPatch): Promise<void> {
    const item = getItem(id)
    if (!item) throw new Error('事项不存在')
    if (item.status !== 'actionable' && item.status !== 'waiting') {
      throw new Error('只有日程中的事项可以编辑')
    }

    const next: Item = { ...item }
    if (patch.content !== undefined) {
      next.content = requireText(patch.content, '事项内容不能为空')
    }
    if (item.status === 'actionable') {
      if (patch.scheduledAt !== undefined) {
        next.scheduledAt = requireTime(patch.scheduledAt, '日程事项必须有时间')
      }
      if (next.scheduledAt === null) throw new Error('日程事项必须有时间')
    } else {
      if (patch.scheduledAt !== undefined) next.scheduledAt = patch.scheduledAt
      if (patch.followUpAt !== undefined) {
        next.followUpAt = requireTime(patch.followUpAt, '委派事项必须有跟进时间')
      }
      if (next.followUpAt === null) throw new Error('委派事项必须有跟进时间')
      if (patch.waitingFor !== undefined) {
        next.waitingFor = requireText(patch.waitingFor, '请填写跟进对象')
      }
    }
    if (patch.isHardTime !== undefined) next.isHardTime = patch.isHardTime

    const projectMap = new Map(projects.value.map((project) => [project.id, project]))
    const currentProject = item.projectId ? (projectMap.get(item.projectId) ?? null) : null

    let targetProject: Project | null = null
    let projectLinkChanged = false
    if (patch.projectId !== undefined && patch.projectId !== item.projectId) {
      if (patch.projectId !== null) {
        targetProject = projectMap.get(patch.projectId) ?? null
        if (!targetProject || targetProject.archived) throw new Error('目标项目不存在或已归档')
      }
      next.projectId = patch.projectId
      projectLinkChanged = true
    }

    interface PendingProjectChange {
      project: Project
      patch: ProjectPatch
      rollback: ProjectPatch
    }
    const projectChanges: PendingProjectChange[] = []
    if (projectLinkChanged) {
      if (currentProject && !currentProject.archived) {
        const remains = items.value.some(
          (other) => other.id !== id && other.projectId === currentProject.id && isOpenItem(other)
        )
        if (!remains) {
          projectChanges.push({
            project: currentProject,
            patch: { stalledSince: Date.now() },
            rollback: { stalledSince: currentProject.stalledSince }
          })
        }
      }
      if (targetProject && targetProject.stalledSince !== null) {
        projectChanges.push({
          project: targetProject,
          patch: { stalledSince: null },
          rollback: { stalledSince: targetProject.stalledSince }
        })
      }
    }

    const itemPatch: ItemPatch = {}
    if (next.content !== item.content) itemPatch.content = next.content
    if (next.scheduledAt !== item.scheduledAt) itemPatch.scheduledAt = next.scheduledAt
    if (next.isHardTime !== item.isHardTime) itemPatch.isHardTime = next.isHardTime
    if (next.projectId !== item.projectId) itemPatch.projectId = next.projectId
    if (next.waitingFor !== item.waitingFor) itemPatch.waitingFor = next.waitingFor
    if (next.followUpAt !== item.followUpAt) itemPatch.followUpAt = next.followUpAt

    if (Object.keys(itemPatch).length === 0 && projectChanges.length === 0) return

    const applied: PendingProjectChange[] = []
    try {
      for (const change of projectChanges) {
        await updateProjectRow(change.project.id, change.patch)
        applied.push(change)
      }
      if (Object.keys(itemPatch).length > 0) {
        await updateItemRow(id, itemPatch)
      }
    } catch (err) {
      for (const change of applied.reverse()) {
        await updateProjectRow(change.project.id, change.rollback).catch(() => undefined)
      }
      throw err
    }

    // 内存与云端保持一致（用云端成功后的值）
    item.content = next.content
    item.scheduledAt = next.scheduledAt
    item.isHardTime = next.isHardTime
    item.projectId = next.projectId
    item.waitingFor = next.waitingFor
    item.followUpAt = next.followUpAt
    for (const change of projectChanges) {
      if (change.patch.stalledSince !== undefined) {
        change.project.stalledSince = change.patch.stalledSince
      }
    }
  }

  return {
    projects,
    items,
    loaded,
    loading,
    loadingError,
    inboxItems,
    inboxCount,
    somedayItems,
    somedayCount,
    pendingFollowUpProjects,
    getItem,
    getProject,
    getProjectOpenItems,
    loadFromCloud,
    reset,
    captureToInbox,
    dropItem,
    moveToSomeday,
    undoItemChange,
    scheduleItem,
    delegateItem,
    rescheduleWaiting,
    completeItem,
    uncompleteItem,
    createProject,
    createProjectFromItem,
    addNextAction,
    completeProject,
    endProject,
    reopenProject,
    markProjectStalled,
    updateItem
  }
})
