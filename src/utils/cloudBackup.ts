import { cloud, toFriendlyMessage } from './cloud'
import { buildBackupFile, validateBackup, type BackupPayload } from './localBackup'
import type { BackupFile } from '@/types'

/** 云端备份快照表（每人可有多条，最新一条即当前云端数据） */
const TABLE = 'app_backups'

const COLUMNS = 'id, data, task_count, urge_count, checkin_count, nian_count, created_at'

export interface CloudBackupMeta {
  id: number
  taskCount: number
  urgeCount: number
  checkinCount: number
  nianCount: number
  /** 云端写入时间（ISO 字符串，由数据库生成） */
  createdAt: string
}

export interface CloudBackupRecord extends CloudBackupMeta {
  data: BackupFile
}

interface BackupRow {
  id: number
  data: unknown
  task_count: number | null
  urge_count: number | null
  checkin_count: number | null
  nian_count: number | null
  created_at: string
}

function toMeta(row: BackupRow): CloudBackupMeta {
  return {
    id: row.id,
    taskCount: row.task_count ?? 0,
    urgeCount: row.urge_count ?? 0,
    checkinCount: row.checkin_count ?? 0,
    nianCount: row.nian_count ?? 0,
    createdAt: row.created_at
  }
}

/**
 * 把当前本地数据上传为一条云端快照。
 * owner_id 由数据库按登录身份自动填写，前端不传。
 */
export async function uploadBackupToCloud(
  payload: BackupPayload,
  ownerName?: string | null
): Promise<CloudBackupMeta> {
  const backup = buildBackupFile(payload)

  const { data, error } = await cloud.database
    .from(TABLE)
    .insert({
      data: backup,
      owner_name: ownerName ?? null,
      task_count: backup.tasks.length,
      urge_count: backup.urgeLogs.length,
      checkin_count: backup.checkInRecords.length,
      nian_count: backup.nians?.length ?? 0,
      client_updated_at: Date.now()
    })
    .select(COLUMNS)
    .single()

  if (error) throw new Error(toFriendlyMessage(error, '上传到云端失败，请稍后重试'))
  if (!data) throw new Error('上传到云端失败，请稍后重试')

  return toMeta(data as BackupRow)
}

/** 读取当前用户最新一条云端快照；没有则返回 null */
export async function fetchLatestCloudBackup(): Promise<CloudBackupRecord | null> {
  const { data, error } = await cloud.database
    .from(TABLE)
    .select(COLUMNS)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw new Error(toFriendlyMessage(error, '读取云端数据失败，请稍后重试'))
  if (!data) return null

  const row = data as BackupRow
  return { ...toMeta(row), data: validateBackup(row.data) }
}

/** 云端快照条数与最近一条的元信息 */
export async function fetchCloudBackupSummary(): Promise<{
  count: number
  latest: CloudBackupMeta | null
}> {
  const { count, error } = await cloud.database
    .from(TABLE)
    .select('id', { count: 'exact', head: true })

  if (error) throw new Error(toFriendlyMessage(error, '读取云端数据失败，请稍后重试'))

  const latest = await fetchLatestCloudBackup()
  return {
    count: count ?? (latest ? 1 : 0),
    latest: latest ? { ...latest } : null
  }
}

/** 删除一条云端快照，返回是否真的删掉了（被 RLS 过滤掉时为 false） */
export async function deleteCloudBackup(id: number): Promise<boolean> {
  const { data, error } = await cloud.database.from(TABLE).delete().eq('id', id).select('id')
  if (error) throw new Error(toFriendlyMessage(error, '删除云端备份失败'))
  const removed = Array.isArray(data) ? data : []
  return removed.length > 0
}
