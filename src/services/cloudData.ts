import { cloud, toFriendlyMessage } from '@/utils/cloud'
import { trackWrite } from '@/utils/netActivity'
import type {
  CheckInRecord,
  EmotionIntensity,
  InterventionType,
  Item,
  ItemStatus,
  Outcome,
  PeriodType,
  Project,
  Task,
  TaskType,
  UrgeLog
} from '@/types'
import type {
  CheckInRecordRow,
  ItemInsert,
  ItemRow,
  ProjectInsert,
  ProjectRow,
  TaskRow,
  UrgeLogRow,
  UserPreferencesRow
} from '@/types/database'

export interface UserCloudData {
  tasks: Task[]
  urgeLogs: UrgeLog[]
  checkInRecords: CheckInRecord[]
  recentDumpInputs: string[]
}

interface ErrorLike {
  message?: string
  code?: string
  kind?: string
}

function fail(error: ErrorLike | null | undefined, fallback: string): never {
  throw new Error(toFriendlyMessage(error, fallback))
}

function nowIso(): string {
  return new Date().toISOString()
}

type InsertTable = 'tasks' | 'urge_logs' | 'check_in_records' | 'projects' | 'items'

/** 表名是联合类型时 SDK 推不出统一的签名，这里只声明用到的那几个方法 */
interface LooseTable {
  insert(row: object): PromiseLike<{ error: unknown }>
  select(cols: 'id'): {
    eq(col: 'id', id: string): { maybeSingle(): PromiseLike<{ data: unknown; error: unknown }> }
  }
}

function looseTable(name: InsertTable): LooseTable {
  return cloud.database.from(name) as unknown as LooseTable
}

async function rowExists(name: InsertTable, id: string): Promise<boolean> {
  try {
    const { data, error } = await looseTable(name).select('id').eq('id', id).maybeSingle()
    return !error && data !== null && data !== undefined
  } catch {
    return false
  }
}

/**
 * 插入一行（id 由前端生成）。
 * 网络层失败（断线、超时）时请求可能已经到了服务器，只是回应丢了：
 * 回查一次这行在不在，在就算成功，免得用户点「重试」时存出两条。
 */
async function insertRow<R extends { id: string }>(
  name: InsertTable,
  row: R,
  fallback: string
): Promise<void> {
  const { error } = await trackWrite(looseTable(name).insert(row))
  if (!error) return
  if ((error as ErrorLike).kind === 'network' && (await rowExists(name, row.id))) return
  fail(error as ErrorLike, fallback)
}

// ============ 行 <-> 业务对象映射 ============

function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    name: row.name,
    type: row.type as TaskType,
    isEnabled: row.is_enabled,
    startDate: row.start_date,
    endDate: row.end_date,
    periodType: row.period_type as PeriodType,
    customDays: row.custom_days ?? undefined,
    targetCompletion: row.target_completion ?? undefined
  }
}

function toUrgeLog(row: UrgeLogRow): UrgeLog {
  return {
    id: row.id,
    timestamp: row.occurred_at,
    assignedIntervention: (row.assigned_intervention as InterventionType | null) ?? null,
    isCompleted: row.is_completed,
    outcome: (row.outcome as Outcome) ?? null,
    triggerReason: row.trigger_reason ?? undefined,
    cognitiveTag: row.cognitive_tag ?? undefined,
    emotionTag: row.emotion_tag ?? undefined,
    emotionIntensity: (row.emotion_intensity as EmotionIntensity | null) ?? undefined,
    taskId: row.task_id ?? undefined
  }
}

function toCheckIn(row: CheckInRecordRow): CheckInRecord {
  return {
    id: row.id,
    taskId: row.task_id,
    timestamp: row.checked_at,
    isCompleted: row.is_completed,
    dateKey: row.date_key
  }
}

// ============ 全量加载 ============

export async function fetchUserCloudData(): Promise<UserCloudData> {
  const [tasksRes, urgeRes, checkInRes, prefsRes] = await Promise.all([
    cloud.database.from('tasks').select('*').order('created_at', { ascending: true }),
    cloud.database
      .from('urge_logs')
      .select('*')
      .order('occurred_at', { ascending: false })
      .order('id', { ascending: false }),
    cloud.database.from('check_in_records').select('*').order('checked_at', { ascending: true }),
    cloud.database.from('user_preferences').select('recent_dump_inputs').maybeSingle()
  ])

  if (tasksRes.error) fail(tasksRes.error as ErrorLike, '读取任务失败，请稍后重试')
  if (urgeRes.error) fail(urgeRes.error as ErrorLike, '读取冲动记录失败，请稍后重试')
  if (checkInRes.error) fail(checkInRes.error as ErrorLike, '读取打卡记录失败，请稍后重试')
  if (prefsRes.error) fail(prefsRes.error as ErrorLike, '读取设置失败，请稍后重试')

  let prefs = prefsRes.data as Pick<UserPreferencesRow, 'recent_dump_inputs'> | null

  // 首次使用：初始化偏好记录（只存最近输入的倾诉短语）
  if (!prefs) {
    const { data, error } = await trackWrite(
      cloud.database
        .from('user_preferences')
        .insert({ recent_dump_inputs: [] })
        .select('recent_dump_inputs')
        .single()
    )
    if (error) fail(error as ErrorLike, '初始化用户设置失败，请稍后重试')
    prefs = data as Pick<UserPreferencesRow, 'recent_dump_inputs'>
  }

  return {
    tasks: ((tasksRes.data ?? []) as TaskRow[]).map(toTask),
    urgeLogs: ((urgeRes.data ?? []) as UrgeLogRow[]).map(toUrgeLog),
    checkInRecords: ((checkInRes.data ?? []) as CheckInRecordRow[]).map(toCheckIn),
    recentDumpInputs: Array.isArray(prefs.recent_dump_inputs)
      ? prefs.recent_dump_inputs.filter((item): item is string => typeof item === 'string')
      : []
  }
}

// ============ tasks ============

export async function insertTask(task: Task): Promise<void> {
  await insertRow(
    'tasks',
    {
      id: task.id,
      name: task.name,
      type: task.type,
      is_enabled: task.isEnabled,
      start_date: task.startDate,
      end_date: task.endDate,
      period_type: task.periodType,
      custom_days: task.customDays ?? null,
      target_completion: task.targetCompletion ?? null
    },
    '创建任务失败，请稍后重试'
  )
}

export interface TaskPatch {
  name?: string
  isEnabled?: boolean
  startDate?: number
  endDate?: number
  periodType?: PeriodType
  customDays?: number
  targetCompletion?: number
}

export async function updateTaskRow(id: string, patch: TaskPatch): Promise<void> {
  const row: Record<string, unknown> = {}
  if (patch.name !== undefined) row.name = patch.name
  if (patch.isEnabled !== undefined) row.is_enabled = patch.isEnabled
  if (patch.startDate !== undefined) row.start_date = patch.startDate
  if (patch.endDate !== undefined) row.end_date = patch.endDate
  if (patch.periodType !== undefined) row.period_type = patch.periodType
  if (patch.customDays !== undefined) row.custom_days = patch.customDays
  if (patch.targetCompletion !== undefined) row.target_completion = patch.targetCompletion
  if (Object.keys(row).length === 0) return

  const { data, error } = await trackWrite(
    cloud.database.from('tasks').update(row).eq('id', id).select('id')
  )
  if (error) fail(error as ErrorLike, '更新任务失败，请稍后重试')
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('任务不存在或无权修改，请刷新后重试')
  }
}

export async function deleteTaskCascade(taskId: string): Promise<void> {
  const [logsRes, checkInsRes] = await trackWrite(
    Promise.all([
      cloud.database.from('urge_logs').delete().eq('task_id', taskId),
      cloud.database.from('check_in_records').delete().eq('task_id', taskId)
    ])
  )
  if (logsRes.error) fail(logsRes.error as ErrorLike, '删除任务关联记录失败，请稍后重试')
  if (checkInsRes.error) fail(checkInsRes.error as ErrorLike, '删除任务打卡记录失败，请稍后重试')

  const { error } = await trackWrite(cloud.database.from('tasks').delete().eq('id', taskId))
  if (error) fail(error as ErrorLike, '删除任务失败，请稍后重试')
}

// ============ urge_logs ============

export async function insertUrgeLog(log: UrgeLog): Promise<void> {
  await insertRow(
    'urge_logs',
    {
      id: log.id,
      occurred_at: log.timestamp,
      assigned_intervention: log.assignedIntervention ?? null,
      is_completed: log.isCompleted,
      outcome: log.outcome ?? null,
      trigger_reason: log.triggerReason ?? null,
      cognitive_tag: log.cognitiveTag ?? null,
      emotion_tag: log.emotionTag ?? null,
      emotion_intensity: log.emotionIntensity ?? null,
      task_id: log.taskId ?? null
    },
    '保存冲动记录失败，请稍后重试'
  )
}

export interface UrgeLogPatch {
  assignedIntervention?: InterventionType | null
  isCompleted?: boolean
  outcome?: Outcome
  triggerReason?: string
  cognitiveTag?: string
  emotionTag?: string
  emotionIntensity?: EmotionIntensity
  taskId?: string | null
}

export async function updateUrgeLogRow(id: string, patch: UrgeLogPatch): Promise<void> {
  const row: Record<string, unknown> = { updated_at: nowIso() }
  if (patch.assignedIntervention !== undefined) {
    row.assigned_intervention = patch.assignedIntervention
  }
  if (patch.isCompleted !== undefined) row.is_completed = patch.isCompleted
  if (patch.outcome !== undefined) row.outcome = patch.outcome
  if (patch.triggerReason !== undefined) row.trigger_reason = patch.triggerReason
  if (patch.cognitiveTag !== undefined) row.cognitive_tag = patch.cognitiveTag
  if (patch.emotionTag !== undefined) row.emotion_tag = patch.emotionTag
  if (patch.emotionIntensity !== undefined) row.emotion_intensity = patch.emotionIntensity
  if (patch.taskId !== undefined) row.task_id = patch.taskId

  const { data, error } = await trackWrite(
    cloud.database.from('urge_logs').update(row).eq('id', id).select('id')
  )
  if (error) fail(error as ErrorLike, '更新冲动记录失败，请稍后重试')
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('冲动记录不存在或无权修改，请刷新后重试')
  }
}

export async function deleteUrgeLogRow(id: string): Promise<void> {
  const { error } = await trackWrite(cloud.database.from('urge_logs').delete().eq('id', id))
  if (error) fail(error as ErrorLike, '删除冲动记录失败，请稍后重试')
}

// ============ check_in_records ============

export async function insertCheckInRecord(record: CheckInRecord): Promise<void> {
  await insertRow(
    'check_in_records',
    {
      id: record.id,
      task_id: record.taskId,
      checked_at: record.timestamp,
      is_completed: record.isCompleted,
      date_key: record.dateKey
    },
    '打卡失败，请稍后重试'
  )
}

export async function deleteCheckInRow(id: string): Promise<void> {
  const { error } = await trackWrite(cloud.database.from('check_in_records').delete().eq('id', id))
  if (error) fail(error as ErrorLike, '删除打卡记录失败，请稍后重试')
}

// ============ user_preferences ============

export async function saveRecentDumpInputs(inputs: string[]): Promise<void> {
  const { error } = await trackWrite(
    cloud.database.from('user_preferences').upsert(
      {
        recent_dump_inputs: inputs,
        updated_at: nowIso()
      },
      { onConflict: 'owner_id' }
    )
  )
  if (error) fail(error as ErrorLike, '保存最近倾诉失败，请稍后重试')
}

// ============ projects / items（事项管理域）行映射 ============

function toProject(row: ProjectRow): Project {
  return {
    id: row.id,
    title: row.title,
    outcome: row.outcome,
    stalledSince: row.stalled_since ?? null,
    createdAt: row.created_at,
    completedAt: row.completed_at ?? null,
    archived: row.archived,
    endedReason: row.ended_reason === 'dropped' ? 'dropped' : null
  }
}

function toItem(row: ItemRow): Item {
  return {
    id: row.id,
    content: row.content,
    status: row.status as ItemStatus,
    projectId: row.project_id ?? null,
    scheduledAt: row.scheduled_at ?? null,
    isHardTime: row.is_hard_time,
    waitingFor: row.waiting_for ?? null,
    followUpAt: row.follow_up_at ?? null,
    createdAt: row.created_at,
    completedAt: row.completed_at ?? null
  }
}

export interface ItemCloudData {
  projects: Project[]
  items: Item[]
}

export async function fetchItemCloudData(): Promise<ItemCloudData> {
  const [projectsRes, itemsRes] = await Promise.all([
    cloud.database.from('projects').select('*').order('created_at', { ascending: true }),
    cloud.database.from('items').select('*').order('created_at', { ascending: true })
  ])
  if (projectsRes.error) fail(projectsRes.error as ErrorLike, '读取项目失败，请稍后重试')
  if (itemsRes.error) fail(itemsRes.error as ErrorLike, '读取事项失败，请稍后重试')

  return {
    projects: ((projectsRes.data ?? []) as ProjectRow[]).map(toProject),
    items: ((itemsRes.data ?? []) as ItemRow[]).map(toItem)
  }
}

function projectToInsert(project: Project): ProjectInsert {
  return {
    id: project.id,
    title: project.title,
    outcome: project.outcome,
    stalled_since: project.stalledSince,
    created_at: project.createdAt,
    completed_at: project.completedAt,
    archived: project.archived
  }
}

export async function insertProject(project: Project): Promise<void> {
  await insertRow('projects', projectToInsert(project), '保存项目失败，请稍后重试')
}

export interface ProjectPatch {
  title?: string
  outcome?: string
  stalledSince?: number | null
  completedAt?: number | null
  archived?: boolean
  endedReason?: 'dropped' | null
}

/** 云端 projects 表还没加 ended_reason 列时的提示（只有「不做了」会用到这一列） */
export const ENDED_REASON_MISSING = '云端项目表还没加 ended_reason 字段，暂时不能标记「不做了」'

export async function updateProjectRow(id: string, patch: ProjectPatch): Promise<void> {
  const row: Record<string, unknown> = {}
  if (patch.title !== undefined) row.title = patch.title
  if (patch.outcome !== undefined) row.outcome = patch.outcome
  if (patch.stalledSince !== undefined) row.stalled_since = patch.stalledSince
  if (patch.completedAt !== undefined) row.completed_at = patch.completedAt
  if (patch.archived !== undefined) row.archived = patch.archived
  if (patch.endedReason !== undefined) row.ended_reason = patch.endedReason
  if (Object.keys(row).length === 0) return

  const { data, error } = await trackWrite(
    cloud.database.from('projects').update(row).eq('id', id).select('id')
  )
  if (error) {
    if (String((error as ErrorLike).message ?? '').includes('ended_reason')) {
      throw new Error(ENDED_REASON_MISSING)
    }
    fail(error as ErrorLike, '更新项目失败，请稍后重试')
  }
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('项目不存在或无权修改，请刷新后重试')
  }
}

export async function deleteProjectRow(id: string): Promise<void> {
  const { error } = await trackWrite(cloud.database.from('projects').delete().eq('id', id))
  if (error) fail(error as ErrorLike, '删除项目失败，请稍后重试')
}

function itemToInsert(item: Item): ItemInsert {
  return {
    id: item.id,
    content: item.content,
    status: item.status,
    project_id: item.projectId,
    scheduled_at: item.scheduledAt,
    is_hard_time: item.isHardTime,
    waiting_for: item.waitingFor,
    follow_up_at: item.followUpAt,
    created_at: item.createdAt,
    completed_at: item.completedAt
  }
}

export async function insertItem(item: Item): Promise<void> {
  await insertRow('items', itemToInsert(item), '保存事项失败，请稍后重试')
}

export interface ItemPatch {
  content?: string
  status?: ItemStatus
  projectId?: string | null
  scheduledAt?: number | null
  isHardTime?: boolean
  waitingFor?: string | null
  followUpAt?: number | null
  completedAt?: number | null
}

export async function updateItemRow(id: string, patch: ItemPatch): Promise<void> {
  const row: Record<string, unknown> = {}
  if (patch.content !== undefined) row.content = patch.content
  if (patch.status !== undefined) row.status = patch.status
  if (patch.projectId !== undefined) row.project_id = patch.projectId
  if (patch.scheduledAt !== undefined) row.scheduled_at = patch.scheduledAt
  if (patch.isHardTime !== undefined) row.is_hard_time = patch.isHardTime
  if (patch.waitingFor !== undefined) row.waiting_for = patch.waitingFor
  if (patch.followUpAt !== undefined) row.follow_up_at = patch.followUpAt
  if (patch.completedAt !== undefined) row.completed_at = patch.completedAt
  if (Object.keys(row).length === 0) return

  const { data, error } = await trackWrite(
    cloud.database.from('items').update(row).eq('id', id).select('id')
  )
  if (error) fail(error as ErrorLike, '更新事项失败，请稍后重试')
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('事项不存在或无权修改，请刷新后重试')
  }
}

export async function deleteItemRow(id: string): Promise<void> {
  const { error } = await trackWrite(cloud.database.from('items').delete().eq('id', id))
  if (error) fail(error as ErrorLike, '删除事项失败，请稍后重试')
}

// ============ 清空当前用户全部数据 ============

export async function clearUserCloudData(): Promise<void> {
  const [tasksRes, urgeRes, checkInRes, prefsRes, projectsRes, itemsRes] = await trackWrite(
    Promise.all([
      cloud.database.from('tasks').delete().neq('id', ''),
      cloud.database.from('urge_logs').delete().neq('id', ''),
      cloud.database.from('check_in_records').delete().neq('id', ''),
      cloud.database.from('user_preferences').delete().neq('owner_id', ''),
      cloud.database.from('projects').delete().neq('id', ''),
      cloud.database.from('items').delete().neq('id', '')
    ])
  )
  const firstError =
    tasksRes.error ||
    urgeRes.error ||
    checkInRes.error ||
    prefsRes.error ||
    projectsRes.error ||
    itemsRes.error
  if (firstError) fail(firstError as ErrorLike, '清除数据失败，请稍后重试')
}
