/** 云端数据库各业务表的行结构（供 SDK 做类型推导） */

export interface TaskRow {
  id: string
  owner_id: string
  name: string
  type: string
  is_enabled: boolean
  start_date: number
  end_date: number
  period_type: string
  custom_days: number | null
  target_completion: number | null
  created_at: string
}

export interface TaskInsert {
  id: string
  /** 由数据库按登录身份自动填写，前端不传 */
  owner_id?: string
  name: string
  type: string
  is_enabled?: boolean
  start_date: number
  end_date: number
  period_type?: string
  custom_days?: number | null
  target_completion?: number | null
  created_at?: string
}

export interface UrgeLogRow {
  id: string
  owner_id: string
  occurred_at: number
  assigned_intervention: string | null
  is_completed: boolean
  outcome: string | null
  trigger_reason: string | null
  cognitive_tag: string | null
  emotion_tag: string | null
  emotion_intensity: string | null
  task_id: string | null
  created_at: string
  updated_at: string
}

export interface UrgeLogInsert {
  id: string
  owner_id?: string
  occurred_at: number
  assigned_intervention?: string | null
  is_completed?: boolean
  outcome?: string | null
  trigger_reason?: string | null
  cognitive_tag?: string | null
  emotion_tag?: string | null
  emotion_intensity?: string | null
  task_id?: string | null
  created_at?: string
  updated_at?: string
}

export interface CheckInRecordRow {
  id: string
  owner_id: string
  task_id: string
  checked_at: number
  is_completed: boolean
  date_key: string
  created_at: string
}

export interface CheckInRecordInsert {
  id: string
  owner_id?: string
  task_id: string
  checked_at: number
  is_completed?: boolean
  date_key: string
  created_at?: string
}

export interface UserPreferencesRow {
  owner_id: string
  recent_dump_inputs: string[]
  created_at: string
  updated_at: string
}

export interface UserPreferencesInsert {
  owner_id?: string
  recent_dump_inputs?: string[]
  created_at?: string
  updated_at?: string
}

export interface ProjectRow {
  id: string
  owner_id: string
  title: string
  outcome: string
  stalled_since: number | null
  created_at: number
  completed_at: number | null
  archived: boolean
  /** 'dropped' = 放弃；完成或进行中为 null。老表可能还没有这一列 */
  ended_reason?: string | null
}

export interface ProjectInsert {
  id: string
  owner_id?: string
  title: string
  outcome: string
  stalled_since?: number | null
  created_at: number
  completed_at?: number | null
  archived?: boolean
}

export interface ItemRow {
  id: string
  owner_id: string
  content: string
  status: string
  project_id: string | null
  scheduled_at: number | null
  is_hard_time: boolean
  waiting_for: string | null
  follow_up_at: number | null
  created_at: number
  completed_at: number | null
}

export interface ItemInsert {
  id: string
  owner_id?: string
  content: string
  status?: string
  project_id?: string | null
  scheduled_at?: number | null
  is_hard_time?: boolean
  waiting_for?: string | null
  follow_up_at?: number | null
  created_at: number
  completed_at?: number | null
}

export interface Database {
  public: {
    Tables: {
      tasks: {
        Row: TaskRow
        Insert: TaskInsert
        Update: Partial<TaskInsert>
        Relationships: []
      }
      urge_logs: {
        Row: UrgeLogRow
        Insert: UrgeLogInsert
        Update: Partial<UrgeLogInsert>
        Relationships: []
      }
      check_in_records: {
        Row: CheckInRecordRow
        Insert: CheckInRecordInsert
        Update: Partial<CheckInRecordInsert>
        Relationships: []
      }
      user_preferences: {
        Row: UserPreferencesRow
        Insert: UserPreferencesInsert
        Update: Partial<UserPreferencesInsert>
        Relationships: []
      }
      projects: {
        Row: ProjectRow
        Insert: ProjectInsert
        Update: Partial<ProjectInsert>
        Relationships: []
      }
      items: {
        Row: ItemRow
        Insert: ItemInsert
        Update: Partial<ItemInsert>
        Relationships: []
      }
    }
    Views: Record<never, never>
    Functions: Record<never, never>
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}
