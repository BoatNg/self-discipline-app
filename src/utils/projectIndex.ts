import type { Item, Project } from '@/types'
import { DAY_MS } from './scheduleGroups'

export interface ProjectIndexEntry {
  project: Project
  /** 最靠前的一条未完成下一步（停滞时为空） */
  nextItem: Item | null
  /** 项目当前未完成的下一步数量 */
  openCount: number
  isStalled: boolean
  stalledDays: number
  stalledAt: number | null
}

export interface ProjectIndex {
  /** 停滞项目：停得最久的在最上（stalledSince 从早到晚） */
  stalled: ProjectIndexEntry[]
  /** 活跃项目：按当前 #next 时间升序 */
  active: ProjectIndexEntry[]
  /** 已归档项目 */
  archived: Project[]
}

function dueTimeOf(item: Item): number {
  if (item.status === 'waiting') return item.followUpAt ?? item.scheduledAt ?? Number.MAX_SAFE_INTEGER
  return item.scheduledAt ?? Number.MAX_SAFE_INTEGER
}

/**
 * 项目索引：停滞置顶防蒸发，活跃按最早一条下一步的时间排序，归档折叠。
 * 活跃定义：项目未归档，且有至少一条归属该项目、状态为 actionable / waiting 的条目；
 * 一条都没有即停滞（委派的 waiting 也算下一步，它有跟进时间，到点处理）。
 */
export function buildProjectIndex(
  projects: Project[],
  items: Item[],
  now = Date.now()
): ProjectIndex {
  const openByProject = new Map<string, Item[]>()
  for (const item of items) {
    if (!item.projectId) continue
    if (item.status !== 'actionable' && item.status !== 'waiting') continue
    const list = openByProject.get(item.projectId)
    if (list) list.push(item)
    else openByProject.set(item.projectId, [item])
  }
  for (const list of openByProject.values()) {
    list.sort((a, b) => dueTimeOf(a) - dueTimeOf(b) || a.createdAt - b.createdAt)
  }

  const stalled: ProjectIndexEntry[] = []
  const active: ProjectIndexEntry[] = []
  const archived: Project[] = []

  for (const project of projects) {
    if (project.archived) {
      archived.push(project)
      continue
    }
    const openItems = openByProject.get(project.id) ?? []
    if (openItems.length > 0) {
      active.push({
        project,
        nextItem: openItems[0],
        openCount: openItems.length,
        isStalled: false,
        stalledDays: 0,
        stalledAt: null
      })
    } else {
      const stalledAt = project.stalledSince ?? project.createdAt
      stalled.push({
        project,
        nextItem: null,
        openCount: 0,
        isStalled: true,
        stalledDays: Math.max(0, Math.floor((now - stalledAt) / DAY_MS)),
        stalledAt
      })
    }
  }

  stalled.sort((a, b) => (a.stalledAt ?? 0) - (b.stalledAt ?? 0))
  active.sort((a, b) => {
    const diff = dueTimeOf(a.nextItem!) - dueTimeOf(b.nextItem!)
    if (diff !== 0) return diff
    return a.project.createdAt - b.project.createdAt
  })
  archived.sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt))

  return { stalled, active, archived }
}

/** 停滞超过 days 天的活跃项目（用于项目页顶部汇总提醒） */
export function getStalledOverDays(
  projects: Project[],
  items: Item[],
  now = Date.now(),
  days = 7
): ProjectIndexEntry[] {
  const index = buildProjectIndex(projects, items, now)
  const threshold = days * DAY_MS
  return index.stalled.filter((entry) => (entry.stalledAt ?? 0) > 0 && now - (entry.stalledAt ?? 0) > threshold)
}
