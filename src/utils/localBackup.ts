import type { BackupFile, Task, UrgeLog, CheckInRecord, DumpOption, Nian } from '@/types'

export const BACKUP_VERSION = 1

export interface BackupPayload {
  tasks: Task[]
  urgeLogs: UrgeLog[]
  checkInRecords: CheckInRecord[]
  dumpOptions?: DumpOption[]
  nians?: Nian[]
}

const isArray = (value: unknown): value is unknown[] => Array.isArray(value)

/**
 * 把当前本地数据组装成备份对象
 */
export function buildBackupFile(payload: BackupPayload): BackupFile {
  return {
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    tasks: payload.tasks,
    urgeLogs: payload.urgeLogs,
    checkInRecords: payload.checkInRecords,
    dumpOptions: payload.dumpOptions,
    nians: payload.nians
  }
}

const pad = (num: number) => num.toString().padStart(2, '0')

export function backupFileName(date = new Date()): string {
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours()
  )}${pad(date.getMinutes())}`
  return `一念备份-${stamp}.json`
}

/**
 * 触发浏览器下载，把备份写成 JSON 文件（纯本地，无网络请求）
 */
export function downloadBackup(file: BackupFile): void {
  const blob = new Blob([JSON.stringify(file, null, 2)], {
    type: 'application/json;charset=utf-8'
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = backupFileName()
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * 校验解析后的 JSON，保证结构可用，否则抛出中文错误
 */
export function validateBackup(raw: unknown): BackupFile {
  if (!raw || typeof raw !== 'object') {
    throw new Error('文件内容不是有效的备份数据')
  }

  const data = raw as Partial<BackupFile>

  if (!isArray(data.tasks) && !isArray(data.urgeLogs)) {
    throw new Error('备份文件缺少任务或记录数据')
  }

  return {
    version: typeof data.version === 'number' ? data.version : BACKUP_VERSION,
    exportedAt: typeof data.exportedAt === 'number' ? data.exportedAt : Date.now(),
    tasks: isArray(data.tasks) ? (data.tasks as Task[]) : [],
    urgeLogs: isArray(data.urgeLogs) ? (data.urgeLogs as UrgeLog[]) : [],
    checkInRecords: isArray(data.checkInRecords) ? (data.checkInRecords as CheckInRecord[]) : [],
    dumpOptions: isArray(data.dumpOptions) ? (data.dumpOptions as DumpOption[]) : undefined,
    nians: isArray(data.nians) ? (data.nians as Nian[]) : undefined
  }
}

/**
 * 读取用户选择的备份文件
 */
export async function readBackupFile(file: File): Promise<BackupFile> {
  const text = await file.text()

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('无法解析文件，请选择由「一念」导出的 JSON 备份')
  }

  return validateBackup(parsed)
}
