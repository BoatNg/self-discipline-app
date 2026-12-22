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

// 记录页升级相关类型
export type TaskDayStatus = 'SUCCESS' | 'FAILURE' | 'PENDING'

export interface TaskDayState {
  taskId: string
  dateKey: string // YYYY-MM-DD
  status: TaskDayStatus
}

export interface TaskProgress {
  taskId: string
  taskName: string
  taskType: TaskType
  streakDays: number // 最近连续天数；已结束的任务冻结在结束日
  targetDays: number // 任务计划天数
  phase: TaskPhase
  outcome: TaskOutcome | null
  isEnabled: boolean
}

export interface CalendarDayData {
  dateKey: string // YYYY-MM-DD
  date: Date
  isToday: boolean
  isPast: boolean
  taskStates: Record<string, TaskDayStatus> // taskId -> status
}

export interface CalendarViewData {
  days: CalendarDayData[]
  tasks: Task[]
}

export interface AppState {
  tasks: Task[]
  urgeLogs: UrgeLog[]
  checkInRecords: CheckInRecord[] // 新增：打卡记录
  currentInterventionType: InterventionType | null
  isInIntervention: boolean
  currentInterventionStartTime: number | null
}

export interface DumpOption {
  id: string
  text: string
}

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
  nextActionId: string | null // 当前 #next，指向 Item；null = 停滞
  stalledSince: number | null // 变成停滞的时间，用于排序和提醒
  createdAt: number
  completedAt: number | null
  archived: boolean
}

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
