import type { BackupFile } from '@/types'

/** 云端 app_backups 表的行结构（供 SDK 做类型推导） */
export interface AppBackupRow {
  id: number
  owner_id: string
  owner_name: string | null
  data: BackupFile
  task_count: number
  urge_count: number
  checkin_count: number
  nian_count: number
  client_updated_at: number
  created_at: string
}

export interface AppBackupInsert {
  id?: number
  /** 由数据库按登录身份自动填写，前端不传 */
  owner_id?: string
  owner_name?: string | null
  data: BackupFile
  task_count?: number
  urge_count?: number
  checkin_count?: number
  nian_count?: number
  client_updated_at?: number
  created_at?: string
}

export interface Database {
  public: {
    Tables: {
      app_backups: {
        Row: AppBackupRow
        Insert: AppBackupInsert
        Update: Partial<AppBackupInsert>
        Relationships: []
      }
    }
    Views: Record<never, never>
    Functions: Record<never, never>
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}
