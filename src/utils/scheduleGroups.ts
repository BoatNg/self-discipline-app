import type { Item, Project } from '@/types'

export const DAY_MS = 24 * 60 * 60 * 1000

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function startOfDay(ts: number): number {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function addDays(ts: number, days: number): number {
  const d = new Date(ts)
  d.setDate(d.getDate() + days)
  return d.getTime()
}

export function dateKeyOf(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function formatClock(ts: number): string {
  const d = new Date(ts)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

export function formatMonthDay(ts: number): string {
  const d = new Date(ts)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

export function formatFullDateTime(ts: number): string {
  return `${formatMonthDay(ts)} ${formatClock(ts)}`
}

function weekdayLabel(ts: number): string {
  const labels = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return labels[new Date(ts).getDay()]
}

/** 默认计划时间：一小时后（取整点） */
export function defaultScheduleTimestamp(now = Date.now()): number {
  const d = new Date(now + 60 * 60 * 1000)
  d.setMinutes(0, 0, 0)
  return d.getTime()
}

export interface ScheduleEntry {
  item: Item
  project: Project | null
  dueAt: number
  isWaiting: boolean
  isOverdue: boolean
  overdueDays: number
  isToday: boolean
}

export interface ScheduleDayGroup {
  dateKey: string
  dayStart: number
  label: string
  isTomorrow: boolean
  within7Days: boolean
  entries: ScheduleEntry[]
}

export interface ScheduleViewData {
  /** 今天（永远第一组） */
  today: ScheduleEntry[]
  /** 逾期（紧随今天之后，越早到期越靠前） */
  overdue: ScheduleEntry[]
  /** 明天起按天分组（近 7 天 + 更远，全部保留） */
  upcomingDays: ScheduleDayGroup[]
  /** 明天起第 1–7 天 */
  nearDays: ScheduleDayGroup[]
  /** 第 7 天之后 */
  laterDays: ScheduleDayGroup[]
}

function dueTimeOf(item: Item): number | null {
  if (item.status === 'waiting') return item.followUpAt ?? item.scheduledAt ?? null
  if (item.status === 'actionable') return item.scheduledAt ?? null
  return null
}

/** 同一天内：硬性时间置顶，其余按时刻升序；同一时刻先创建的在前 */
function compareDayEntries(a: ScheduleEntry, b: ScheduleEntry): number {
  const aHard = a.item.isHardTime ? 1 : 0
  const bHard = b.item.isHardTime ? 1 : 0
  if (aHard !== bHard) return bHard - aHard
  if (a.dueAt !== b.dueAt) return a.dueAt - b.dueAt
  return a.item.createdAt - b.item.createdAt
}

/**
 * 日程视图 all-in-one 分组：
 * 今天 → 逾期 → 接下来 7 天（按天）→ 更远（按天，不折叠）。
 * 时间依据：普通条目 scheduledAt，委派条目 followUpAt。
 */
export function buildSchedule(
  items: Item[],
  projects: Project[],
  now = Date.now()
): ScheduleViewData {
  const todayStart = startOfDay(now)
  const tomorrowStart = addDays(todayStart, 1)
  const projectMap = new Map(projects.map((project) => [project.id, project]))

  const entries: ScheduleEntry[] = []
  for (const item of items) {
    if (item.status !== 'actionable' && item.status !== 'waiting') continue
    const dueAt = dueTimeOf(item)
    if (dueAt === null) continue
    const isOverdue = dueAt < todayStart
    const isToday = dueAt >= todayStart && dueAt < tomorrowStart
    entries.push({
      item,
      project: item.projectId ? (projectMap.get(item.projectId) ?? null) : null,
      dueAt,
      isWaiting: item.status === 'waiting',
      isOverdue,
      overdueDays: isOverdue
        ? Math.max(1, Math.round((todayStart - startOfDay(dueAt)) / DAY_MS))
        : 0,
      isToday
    })
  }

  const today = entries.filter((e) => e.isToday).sort(compareDayEntries)
  const overdue = entries
    .filter((e) => e.isOverdue)
    .sort((a, b) => a.dueAt - b.dueAt || a.item.createdAt - b.item.createdAt)

  const future = entries.filter((e) => e.dueAt >= tomorrowStart)
  const dayMap = new Map<string, ScheduleDayGroup>()
  for (const entry of future) {
    const dayStart = startOfDay(entry.dueAt)
    const key = dateKeyOf(entry.dueAt)
    let group = dayMap.get(key)
    if (!group) {
      const offset = Math.round((dayStart - todayStart) / DAY_MS)
      group = {
        dateKey: key,
        dayStart,
        label:
          offset === 1
            ? `明天 ${formatMonthDay(entry.dueAt)}`
            : `${formatMonthDay(entry.dueAt)} ${weekdayLabel(entry.dueAt)}`,
        isTomorrow: offset === 1,
        within7Days: offset >= 1 && offset <= 7,
        entries: []
      }
      dayMap.set(key, group)
    }
    group.entries.push(entry)
  }
  const upcomingDays = Array.from(dayMap.values()).sort((a, b) => a.dayStart - b.dayStart)
  for (const group of upcomingDays) {
    group.entries.sort(compareDayEntries)
  }

  return {
    today,
    overdue,
    upcomingDays,
    nearDays: upcomingDays.filter((g) => g.within7Days),
    laterDays: upcomingDays.filter((g) => !g.within7Days)
  }
}

export interface DueReminders {
  /** 委派到点（followUpAt 已到） */
  dueWaiting: Item[]
  /** 今天的硬性时间事项已到点 */
  dueHardTime: Item[]
}

/** 应用内提醒：打开 / 回到前台时检查，到点的委派与硬性事项 */
export function getDueReminders(items: Item[], now = Date.now()): DueReminders {
  const todayStart = startOfDay(now)
  const dueWaiting = items
    .filter((item) => item.status === 'waiting' && item.followUpAt !== null && item.followUpAt <= now)
    .sort((a, b) => (a.followUpAt ?? 0) - (b.followUpAt ?? 0))
  const dueHardTime = items
    .filter(
      (item) =>
        item.status === 'actionable' &&
        item.isHardTime &&
        item.scheduledAt !== null &&
        item.scheduledAt <= now &&
        item.scheduledAt >= todayStart
    )
    .sort((a, b) => (a.scheduledAt ?? 0) - (b.scheduledAt ?? 0))
  return { dueWaiting, dueHardTime }
}
