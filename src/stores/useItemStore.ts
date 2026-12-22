import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { Item, Project } from '@/types'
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

export interface CompleteResult {
  needsFollowUp: boolean
  projectId: string | null
}

/**
 * 事项管理域（v2.0.0）：
 * - 纯云端：所有写操作先落库成功再改内存，失败不污染状态
 * - 与 Task / CheckInRecord / UrgeLog 完全隔离，不参与习惯统计
 * - 在 store 层强制 5.1 不变量（完成的样子非空、任务区必带时间、委派必有跟进时间、
 *   一个项目只有一个 #next、失去 #next 即停滞且 stalledSince 必须可见）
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
    items.value.filter((item) => item.status === 'someday').sort((a, b) => b.createdAt - a.createdAt)
  )

  const somedayCount = computed(() => somedayItems.value.length)

  /**
   * 已完成 #next 但尚未回答「下一个动作是什么」的项目。
   * 正常流程下完成时立即弹追问；万一中途刷新/离开，回到页面仍会继续追问，不会静默跳过。
   */
  const pendingFollowUpProjects = computed(() => {
    const doneIds = new Set(
      items.value.filter((item) => item.status === 'done').map((item) => item.id)
    )
    return projects.value.filter(
      (project) => !project.archived && !!project.nextActionId && doneIds.has(project.nextActionId)
    )
  })

  function getItem(id: string): Item | undefined {
    return items.value.find((item) => item.id === id)
  }

  function getProject(id: string): Project | undefined {
    return projects.value.find((project) => project.id === id)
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

  async function dropItem(id: string): Promise<void> {
    const item = getItem(id)
    if (!item) throw new Error('事项不存在')
    if (item.projectId) {
      const project = getProject(item.projectId)
      if (project && !project.archived && project.nextActionId === id) {
        throw new Error('这是项目当前的下一个动作，请先在项目推进里处理')
      }
    }
    await updateItemRow(id, { status: 'dropped' })
    item.status = 'dropped'
  }

  async function moveToSomeday(id: string): Promise<void> {
    const item = getItem(id)
    if (!item) throw new Error('事项不存在')
    if (item.status === 'done' || item.status === 'dropped') {
      throw new Error('这条已经不在待处理列表里了')
    }
    if (item.projectId) {
      const project = getProject(item.projectId)
      if (project && !project.archived && project.nextActionId === id) {
        throw new Error('这是项目当前的下一个动作，请先在项目推进里处理')
      }
    }
    const patch: ItemPatch = {
      status: 'someday',
      projectId: null,
      scheduledAt: null,
      isHardTime: false,
      waitingFor: null,
      followUpAt: null,
      completedAt: null
    }
    await updateItemRow(id, patch)
    item.status = 'someday'
    item.projectId = null
    item.scheduledAt = null
    item.isHardTime = false
    item.waitingFor = null
    item.followUpAt = null
    item.completedAt = null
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
  async function delegateItem(
    id: string,
    waitingFor: string,
    followUpAt: number
  ): Promise<void> {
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
   * 若它是某个未归档项目的当前 #next，返回 needsFollowUp=true，
   * 由界面立即弹出追问（填下一个动作 / 项目已完成 / 标记停滞）。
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

    const project = projects.value.find(
      (p) => !p.archived && p.nextActionId === id
    )
    return { needsFollowUp: !!project, projectId: project?.id ?? null }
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
      nextActionId: itemId,
      stalledSince: null,
      createdAt: now,
      completedAt: null,
      archived: false
    }

    // 先插 Item 再插 Project：保证 project.nextActionId 始终指向真实存在的条目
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
      nextActionId: itemId,
      stalledSince: null,
      createdAt: now,
      completedAt: null,
      archived: false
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

  function hasBlockingNext(project: Project): boolean {
    if (!project.nextActionId) return false
    const current = getItem(project.nextActionId)
    if (!current) return false
    return current.status === 'actionable' || current.status === 'waiting'
  }

  /** 回答「下一个动作是什么」：新建一个带时间的 #next，项目恢复推进 */
  async function chooseNextAction(projectId: string, input: NextActionInput): Promise<Item> {
    const project = getProject(projectId)
    if (!project) throw new Error('项目不存在')
    if (project.archived) throw new Error('项目已完成归档')
    if (hasBlockingNext(project)) throw new Error('这个项目已经有下一个动作了，先完成它')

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
    try {
      await updateProjectRow(projectId, { nextActionId: item.id, stalledSince: null })
    } catch (err) {
      await deleteItemRow(item.id).catch(() => undefined)
      throw err
    }
    items.value.push(item)
    project.nextActionId = item.id
    project.stalledSince = null
    return item
  }

  /** 追问出口：项目已完成 → 归档，清空停滞 */
  async function completeProject(projectId: string): Promise<void> {
    const project = getProject(projectId)
    if (!project) throw new Error('项目不存在')
    if (project.archived) throw new Error('项目已完成归档')
    if (hasBlockingNext(project)) throw new Error('请先完成当前的下一个动作')
    const completedAt = Date.now()
    await updateProjectRow(projectId, {
      completedAt,
      archived: true,
      nextActionId: null,
      stalledSince: null
    })
    project.completedAt = completedAt
    project.archived = true
    project.nextActionId = null
    project.stalledSince = null
  }

  /** 追问出口：暂时想不出 / 在等别人 → 标记停滞，置顶等待回顾 */
  async function markProjectStalled(projectId: string): Promise<void> {
    const project = getProject(projectId)
    if (!project) throw new Error('项目不存在')
    if (project.archived) throw new Error('项目已完成归档')
    if (hasBlockingNext(project)) throw new Error('请先完成当前的下一个动作')
    const stalledSince = Date.now()
    await updateProjectRow(projectId, { nextActionId: null, stalledSince })
    project.nextActionId = null
    project.stalledSince = stalledSince
  }

  // ============ 编辑日程条目 ============

  /**
   * 编辑日程中条目的内容 / 时间 / 归属。
   * 归属规则：一个项目同时只有一个未完成的 #next；
   * 把条目移出项目（或移入别的项目）时，旧项目立即进入停滞。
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
    const wasNextOfCurrent = !!currentProject && currentProject.nextActionId === id

    let targetProject: Project | null = null
    let projectLinkChanged = false
    if (patch.projectId !== undefined && patch.projectId !== item.projectId) {
      if (patch.projectId !== null) {
        targetProject = projectMap.get(patch.projectId) ?? null
        if (!targetProject || targetProject.archived) throw new Error('目标项目不存在或已归档')
        // 目标项目已有一个未完成的 #next 时不允许再塞入
        if (
          targetProject.nextActionId &&
          targetProject.nextActionId !== id &&
          hasBlockingNext(targetProject)
        ) {
          throw new Error('这个项目已经有下一个动作了，先完成它')
        }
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
      if (currentProject && wasNextOfCurrent) {
        projectChanges.push({
          project: currentProject,
          patch: { nextActionId: null, stalledSince: Date.now() },
          rollback: {
            nextActionId: currentProject.nextActionId,
            stalledSince: currentProject.stalledSince
          }
        })
      }
      if (targetProject) {
        projectChanges.push({
          project: targetProject,
          patch: { nextActionId: id, stalledSince: null },
          rollback: {
            nextActionId: targetProject.nextActionId,
            stalledSince: targetProject.stalledSince
          }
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
      if (change.patch.nextActionId !== undefined) {
        change.project.nextActionId = change.patch.nextActionId
      }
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
    loadFromCloud,
    reset,
    captureToInbox,
    dropItem,
    moveToSomeday,
    scheduleItem,
    delegateItem,
    rescheduleWaiting,
    completeItem,
    createProject,
    createProjectFromItem,
    chooseNextAction,
    completeProject,
    markProjectStalled,
    updateItem
  }
})
