import type { CheckInRecord, Item, Task, UrgeLog } from '@/types'
import { calculateTaskDayStatus, generateDateKey } from './streakCalculator'

/** done 做到了 / missed 过期没做到 / open 还没到或还没做 */
export type DayEntryState = 'done' | 'missed' | 'open'

export interface DayEntry {
  id: string
  kind: 'task' | 'item'
  title: string
  state: DayEntryState
  /** 事项的时刻；任务按天计，没有时刻 */
  time: number | null
}

export interface DayRecord {
  dateKey: string
  date: Date
  isToday: boolean
  /** 任务在前，事项按时刻排在后面 */
  entries: DayEntry[]
  done: number
  missed: number
  open: number
  urgeCount: number
  resistedCount: number
}

export interface RecordSource {
  tasks: Task[]
  urgeLogs: UrgeLog[]
  checkInRecords: CheckInRecord[]
  items: Item[]
}

/** 事项归到哪一天：做完的看完成时间，没做完的看计划 / 跟进时间 */
function getItemTime(item: Item): number | null {
  if (item.status === 'done') return item.completedAt
  if (item.status === 'actionable') return item.scheduledAt
  if (item.status === 'waiting') return item.followUpAt ?? item.scheduledAt
  return null
}

/** 某个月每一天的记录，任务与事项合在一起 */
export function buildMonthRecords(
  month: Date,
  source: RecordSource,
  now: Date = new Date()
): DayRecord[] {
  const todayKey = generateDateKey(now)

  const itemsByDay = new Map<string, DayEntry[]>()
  for (const item of source.items) {
    const time = getItemTime(item)
    if (time === null) continue
    const key = generateDateKey(new Date(time))
    const state = item.status === 'done' ? 'done' : key < todayKey ? 'missed' : 'open'
    const list = itemsByDay.get(key) ?? []
    list.push({ id: item.id, kind: 'item', title: item.content, state, time })
    itemsByDay.set(key, list)
  }

  const urgesByDay = new Map<string, UrgeLog[]>()
  for (const log of source.urgeLogs) {
    const key = generateDateKey(new Date(log.timestamp))
    const list = urgesByDay.get(key) ?? []
    list.push(log)
    urgesByDay.set(key, list)
  }

  // 停用的任务不参与记录统计，免得拉低当天的完成比例
  const activeTasks = source.tasks.filter((task) => task.isEnabled)

  const year = month.getFullYear()
  const monthIndex = month.getMonth()
  const dayCount = new Date(year, monthIndex + 1, 0).getDate()

  return Array.from({ length: dayCount }, (_, i) => {
    const date = new Date(year, monthIndex, i + 1)
    const dateKey = generateDateKey(date)

    const entries: DayEntry[] = []
    for (const task of activeTasks) {
      const status = calculateTaskDayStatus(task, date, source.urgeLogs, source.checkInRecords, now)
      if (status === null) continue
      const state = status === 'SUCCESS' ? 'done' : status === 'FAILURE' ? 'missed' : 'open'
      entries.push({ id: task.id, kind: 'task', title: task.name, state, time: null })
    }
    entries.push(...(itemsByDay.get(dateKey) ?? []).sort((a, b) => (a.time ?? 0) - (b.time ?? 0)))

    const urges = urgesByDay.get(dateKey) ?? []
    const countOf = (state: DayEntryState) => entries.filter((e) => e.state === state).length

    return {
      dateKey,
      date,
      isToday: dateKey === todayKey,
      entries,
      done: countOf('done'),
      missed: countOf('missed'),
      open: countOf('open'),
      urgeCount: urges.length,
      resistedCount: urges.filter((log) => log.outcome === 'resisted').length
    }
  })
}

/** 当天做到的比例（0~1）；没有任何安排时为 null */
export function getDayRatio(day: DayRecord): number | null {
  const total = day.entries.length
  return total === 0 ? null : day.done / total
}
