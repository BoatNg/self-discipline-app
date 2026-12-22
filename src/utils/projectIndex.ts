import type { Item, Project } from '@/types'
import { DAY_MS } from './scheduleGroups'

export interface ProjectIndexEntry {
  project: Project
  nextItem: Item | null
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
 * 项目索引：停滞置顶防蒸发，活跃按 #next 时间排序，归档折叠。
 * 停滞定义：项目未归档，且没有一个「未完成的 nextAction」。
 * 委派的 #next（waiting）不算停滞——它有跟进时间，到点处理。
 */
export function buildProjectIndex(
  projects: Project[],
  items: Item[],
  now = Date.now()
): ProjectIndex {
  const itemMap = new Map(items.map((item) => [item.id, item]))
  const stalled: ProjectIndexEntry[] = []
  const active: ProjectIndexEntry[] = []
  const archived: Project[] = []

  for (const project of projects) {
    if (project.archived) {
      archived.push(project)
      continue
    }
    const nextItem = project.nextActionId ? (itemMap.get(project.nextActionId) ?? null) : null
    const hasActiveNext =
      !!nextItem && (nextItem.status === 'actionable' || nextItem.status === 'waiting')

    if (hasActiveNext) {
      active.push({ project, nextItem, isStalled: false, stalledDays: 0, stalledAt: null })
    } else {
      const stalledAt = project.stalledSince ?? project.createdAt
      stalled.push({
        project,
        nextItem: null,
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
