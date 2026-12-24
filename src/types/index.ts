export type InterventionType = 'TIMER' | 'BREATHE' | 'DUMP' | 'EMOTION'

export type EmotionIntensity = 'high' | 'medium' | 'low'
export type Outcome = 'resisted' | 'relapsed' | null

// 新增：任务类型枚举
export type TaskType = 'DONT_WANT' | 'DO_WANT' // "克" | "修"

// 新增：打卡周期类型
export type PeriodType = 'DAILY' | 'WEEKLY' | 'CUSTOM'

// 任务所处阶段（按自然日判断）
export type TaskPhase = 'UPCOMING' | 'ACTIVE' | 'ENDED'

// 任务结束后的结果
export type TaskOutcome = 'COMPLETED' | 'FAILED' | 'HELD' | 'RELAPSED'

export interface UrgeLog {
  id: string
  timestamp: number
  assignedIntervention: InterventionType | null
  isCompleted: boolean
  outcome: Outcome
  triggerReason?: string
  cognitiveTag?: string // 认知卸载时选择的标签
  emotionTag?: string // 情绪标定时选择的标签
  emotionIntensity?: EmotionIntensity // 情绪强度
  taskId?: string // 关联的任务ID
}

// 扩展：Task接口
export interface Task {
  id: string
  name: string
  type: TaskType // 新增：任务类型
  isEnabled: boolean
  startDate: number // 新增：开始时间戳
  endDate: number // 新增：结束时间戳
  periodType: PeriodType // 新增：打卡周期类型
  customDays?: number // 新增：自定义天数（仅当periodType='CUSTOM'时）
  targetCompletion?: number // 新增：目标完成次数
}

export interface TaskStats {
  taskId: string
  taskName: string
  associationCount: number
  resistedCount: number
  relapsedCount: number
  successRate: number
  lastAssociatedAt?: number
}

// 新增：打卡记录接口
export interface CheckInRecord {
  id: string
  taskId: string
  timestamp: number
  isCompleted: boolean // 是否打卡成功
  dateKey: string // 格式: 'YYYY-MM-DD'，用于去重判断
}

export type TaskDayStatus = 'SUCCESS' | 'FAILURE' | 'PENDING'

// ============ 事项管理域（v2.0.0）：与 Task / 习惯统计完全隔离 ============

export type ItemStatus =
  | 'inbox' // 收件箱，未处理
  | 'actionable' // 任务区，已决定什么时候做
  | 'waiting' // 委派出去，等跟进
  | 'someday' // 将来某时
  | 'done'
  | 'dropped'

export interface Project {
  id: string
  title: string
  outcome: string // 完成的样子，创建时必填，不允许空
  stalledSince: number | null // 变成停滞的时间，用于排序和提醒
  createdAt: number
  completedAt: number | null // 结束时间：完成的时间，或放弃的时间
  archived: boolean // 已结束（完成或放弃）
  /**
   * 怎么结束的：目前只记「放弃」。完成的项目是 null——这样云端还没加
   * ended_reason 字段时，「完成」照常能存
   */
  endedReason: 'dropped' | null
}

/** 结束项目的两种结局 */
export type ProjectEnding = 'done' | 'dropped'

export interface Item {
  id: string
  content: string
  status: ItemStatus
  projectId: string | null // 属于哪个项目；null = 单步任务
  scheduledAt: number | null // 计划时间；status 为 actionable 时必填
  isHardTime: boolean // 硬性时间（会议/预约/截止日），排序置顶
  waitingFor: string | null // 委派给谁
  followUpAt: number | null // 跟进时间；status 为 waiting 时必填
  createdAt: number
  completedAt: number | null
}
