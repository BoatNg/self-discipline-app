import { describe, expect, it } from 'vitest'
import type { Item, Project } from '@/types'
import {
  buildSchedule,
  dateKeyOf,
  defaultScheduleTimestamp,
  formatClock,
  formatFullDateTime,
  getDueReminders
} from '@/utils/scheduleGroups'

const NOW = new Date(2026, 11, 22, 15, 0, 0).getTime()
const at = (day: number, hour = 9, minute = 0) => new Date(2026, 11, day, hour, minute, 0).getTime()

let seq = 0
const item = (overrides: Partial<Item> = {}): Item => ({
  id: `i${++seq}`,
  content: '事项',
  status: 'actionable',
  projectId: null,
  scheduledAt: at(22),
  isHardTime: false,
  waitingFor: null,
  followUpAt: null,
  createdAt: NOW - 1000 + seq,
  completedAt: null,
  ...overrides
})

const project = (overrides: Partial<Project> = {}): Project => ({
  id: 'p1',
  title: '换房',
  outcome: '拿证',
  nextActionId: null,
  stalledSince: null,
  createdAt: NOW - 5000,
  completedAt: null,
  archived: false,
  ...overrides
})

describe('buildSchedule：今天 → 逾期 → 近 7 天 → 更远', () => {
  it('今天组：硬性时间置顶，其余按时刻升序，同一时刻先创建的在前', () => {
    const lateHard = item({ content: '20:00 会议', scheduledAt: at(22, 20), isHardTime: true })
    const early = item({ content: '09:00 普通', scheduledAt: at(22, 9) })
    const midday = item({ content: '12:00 普通', scheduledAt: at(22, 12) })
    const earlySameA = item({ content: '09:00 早创建', scheduledAt: at(22, 9), createdAt: 1 })
    const earlySameB = item({ content: '09:00 晚创建', scheduledAt: at(22, 9), createdAt: 2 })

    const data = buildSchedule(
      [early, midday, lateHard, earlySameB, earlySameA],
      [],
      NOW
    )

    expect(data.today.map((e) => e.item.content)).toEqual([
      '20:00 会议',
      '09:00 早创建',
      '09:00 晚创建',
      '09:00 普通',
      '12:00 普通'
    ])
    expect(data.today.every((e) => e.isToday && !e.isOverdue)).toBe(true)
    expect(data.overdue).toHaveLength(0)
    expect(data.upcomingDays).toHaveLength(0)
  })

  it('今天边界：00:00 与 23:59 属今天；昨天 23:59 属逾期 1 天', () => {
    const start = item({ content: '零点', scheduledAt: at(22, 0, 0) })
    const end = item({ content: '最后一分钟', scheduledAt: at(22, 23, 59) })
    const yesterday = item({ content: '昨晚', scheduledAt: at(21, 23, 59) })

    const data = buildSchedule([start, end, yesterday], [], NOW)

    expect(data.today.map((e) => e.item.content)).toEqual(['零点', '最后一分钟'])
    expect(data.overdue).toHaveLength(1)
    expect(data.overdue[0]).toMatchObject({ isOverdue: true, overdueDays: 1 })
  })

  it('逾期组紧随今天之后的数据：越早到期越靠前，硬性时间也不越过今天', () => {
    const twoDaysAgoHard = item({
      content: '两天前硬性',
      scheduledAt: at(20, 10),
      isHardTime: true
    })
    const yesterday = item({ content: '昨天', scheduledAt: at(21, 8) })
    const today = item({ content: '今天', scheduledAt: at(22, 8) })

    const data = buildSchedule([yesterday, twoDaysAgoHard, today], [], NOW)

    expect(data.today.map((e) => e.item.content)).toEqual(['今天'])
    expect(data.overdue.map((e) => e.item.content)).toEqual(['两天前硬性', '昨天'])
    expect(data.overdue.map((e) => e.overdueDays)).toEqual([2, 1])
  })

  it('委派条目按 followUpAt 落组与排序，不按 scheduledAt', () => {
    const waitingToday = item({
      content: '跟进张三',
      status: 'waiting',
      waitingFor: '张三',
      scheduledAt: null,
      followUpAt: at(22, 11)
    })
    const waitingTomorrow = item({
      content: '跟进李四',
      status: 'waiting',
      waitingFor: '李四',
      scheduledAt: null,
      followUpAt: at(23, 9)
    })
    const waitingOverdue = item({
      content: '跟进王五',
      status: 'waiting',
      waitingFor: '王五',
      scheduledAt: null,
      followUpAt: at(20, 9)
    })

    const data = buildSchedule([waitingToday, waitingTomorrow, waitingOverdue], [], NOW)

    expect(data.today.map((e) => e.item.content)).toEqual(['跟进张三'])
    expect(data.today[0].isWaiting).toBe(true)
    expect(data.overdue.map((e) => [e.item.content, e.overdueDays])).toEqual([['跟进王五', 2]])
    expect(data.upcomingDays[0].entries.map((e) => e.item.content)).toEqual(['跟进李四'])
    expect(data.upcomingDays[0].isTomorrow).toBe(true)
  })

  it('未来按天分组：明天标签、7 天内与更远分开，全部保留不折叠', () => {
    const tomorrow = item({ content: '明天中午', scheduledAt: at(23, 12) })
    const tomorrowHard = item({ content: '明天 9 点', scheduledAt: at(23, 9), isHardTime: true })
    const day2 = item({ content: '后天', scheduledAt: at(24, 9) })
    const day7 = item({ content: '第 7 天', scheduledAt: at(29, 9) })
    const day8 = item({ content: '第 8 天', scheduledAt: at(30, 9) })
    const day20 = item({ content: '很久以后', scheduledAt: new Date(2027, 0, 11, 9).getTime() })

    const data = buildSchedule(
      [day20, day8, day7, day2, tomorrow, tomorrowHard],
      [],
      NOW
    )

    expect(data.upcomingDays.map((g) => g.label)).toEqual([
      '明天 12/23',
      '12/24 周四',
      '12/29 周二',
      '12/30 周三',
      '1/11 周一'
    ])
    expect(data.upcomingDays.map((g) => g.within7Days)).toEqual([true, true, true, false, false])
    expect(data.nearDays.map((g) => g.dateKey)).toEqual(['2026-12-23', '2026-12-24', '2026-12-29'])
    expect(data.laterDays.map((g) => g.dateKey)).toEqual(['2026-12-30', '2027-01-11'])
    expect(data.upcomingDays[0].entries.map((e) => e.item.content)).toEqual([
      '明天 9 点',
      '明天中午'
    ])
  })

  it('只展示任务区条目：收件箱 / 以后再说 / 已完成 / 删除不进入日程', () => {
    const items = [
      item({ content: '收件箱', status: 'inbox', scheduledAt: null }),
      item({ content: '以后再说', status: 'someday', scheduledAt: null }),
      item({ content: '完成', status: 'done', completedAt: NOW }),
      item({ content: '删除', status: 'dropped' }),
      item({ content: '缺时间的脏数据', scheduledAt: null })
    ]
    const data = buildSchedule(items, [], NOW)
    expect(data.today).toHaveLength(0)
    expect(data.overdue).toHaveLength(0)
    expect(data.upcomingDays).toHaveLength(0)
  })

  it('条目带上所属项目，未归属项目为 null', () => {
    const proj = project({ id: 'p1', title: '换房' })
    const withProject = item({ projectId: 'p1', content: '预约看房' })
    const standalone = item({ content: '买单步' })

    const data = buildSchedule([withProject, standalone], [proj], NOW)
    expect(data.today[0].project?.title).toBe('换房')
    expect(data.today[1].project).toBeNull()
  })
})

describe('getDueReminders：应用内提醒', () => {
  it('委派到点（含逾期）与今天已到点的硬性事项，不含未来与普通事项', () => {
    const waitingDue = item({
      id: 'w1',
      status: 'waiting',
      waitingFor: '张三',
      scheduledAt: null,
      followUpAt: NOW - 3600_000
    })
    const waitingOverdue = item({
      id: 'w2',
      status: 'waiting',
      waitingFor: '李四',
      scheduledAt: null,
      followUpAt: at(21, 10)
    })
    const waitingFuture = item({
      id: 'w3',
      status: 'waiting',
      waitingFor: '王五',
      scheduledAt: null,
      followUpAt: NOW + 3600_000
    })
    const hardDue = item({
      id: 'h1',
      content: '开会',
      isHardTime: true,
      scheduledAt: NOW - 60_000
    })
    const hardFuture = item({
      id: 'h2',
      content: '晚点开会',
      isHardTime: true,
      scheduledAt: NOW + 60_000
    })
    const hardOverdue = item({
      id: 'h3',
      content: '昨天开会',
      isHardTime: true,
      scheduledAt: at(21, 9)
    })
    const normalDue = item({ id: 'n1', scheduledAt: NOW - 60_000 })

    const reminders = getDueReminders(
      [waitingDue, waitingOverdue, waitingFuture, hardDue, hardFuture, hardOverdue, normalDue],
      NOW
    )

    expect(reminders.dueWaiting.map((i) => i.id)).toEqual(['w2', 'w1'])
    expect(reminders.dueHardTime.map((i) => i.id)).toEqual(['h1'])
  })
})

describe('日期时间辅助函数', () => {
  it('默认计划时间是一小时后的整点（时间戳）', () => {
    expect(defaultScheduleTimestamp(NOW)).toBe(new Date(2026, 11, 22, 16, 0, 0).getTime())
    expect(defaultScheduleTimestamp(new Date(2026, 11, 22, 23, 30).getTime())).toBe(
      new Date(2026, 11, 23, 0, 0, 0).getTime()
    )
  })

  it('格式化时钟、完整时间与日期键', () => {
    expect(formatClock(at(22, 9, 5))).toBe('09:05')
    expect(formatFullDateTime(at(23, 14, 30))).toBe('12/23 14:30')
    expect(dateKeyOf(at(22, 23, 59))).toBe('2026-12-22')
  })
})
