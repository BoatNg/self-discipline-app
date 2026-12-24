/**
 * 测试用的内存版云服务替身：
 * - createFakeDb() 模拟 PostgREST 风格的链式查询、owner RLS、唯一约束与错误注入
 * - createFakeAuth() 模拟 OTP 发码 / 验码 / 会话监听
 *
 * 仅用于单元测试与冒烟测试，不参与生产构建。
 */

type AnyRow = Record<string, any>

export interface FakeError {
  code?: string
  message: string
  kind?: string
}

interface Filter {
  col: string
  op: 'eq' | 'neq'
  value: unknown
}

interface Order {
  col: string
  ascending: boolean
}

interface CallRecord {
  table: string
  op: string
  payload: unknown
  filters: Filter[]
}

function clone<T>(value: T): T {
  if (value === undefined) return value
  return JSON.parse(JSON.stringify(value)) as T
}

function asArray(rows: AnyRow | AnyRow[]): AnyRow[] {
  return Array.isArray(rows) ? rows : [rows]
}

export function createFakeDb(
  options: { ownerId?: string | null; tables?: Record<string, AnyRow[]> } = {}
) {
  const db = {
    ownerId: (options.ownerId === undefined ? 'user-1' : options.ownerId) as string | null,
    tables: {
      tasks: [] as AnyRow[],
      urge_logs: [] as AnyRow[],
      check_in_records: [] as AnyRow[],
      user_preferences: [] as AnyRow[],
      projects: [] as AnyRow[],
      items: [] as AnyRow[],
      ...(options.tables ?? {})
    } as Record<string, AnyRow[]>,
    calls: [] as CallRecord[],
    /** 下一次查询返回该错误（消费一次后清空） */
    nextError: null as FakeError | null,
    /** 指定表上的查询持续返回该错误，直到手动清除 */
    tableErrors: {} as Record<string, FakeError>,
    /** 写操作（增删改）一律返回该错误，读不受影响；演示「保存失败」用 */
    writeError: null as FakeError | null,
    /** 下一次写操作真的写进去了，但回应丢了（返回网络错误） */
    nextLostResponse: false,
    /** 写操作延迟这么多毫秒才返回，模拟慢网 */
    latency: 0,
    /** hold() 后所有查询都卡住，直到 release() */
    gate: null as Promise<void> | null,
    releaseGate: null as (() => void) | null,

    hold() {
      db.gate = new Promise<void>((resolve) => {
        db.releaseGate = resolve
      })
    },
    release() {
      db.releaseGate?.()
      db.gate = null
      db.releaseGate = null
    },

    seed(table: string, rows: AnyRow[] | AnyRow) {
      if (!db.tables[table]) db.tables[table] = []
      for (const row of asArray(rows)) {
        db.tables[table].push({ ...row })
      }
    },
    rows(table: string): AnyRow[] {
      return db.tables[table] ?? []
    },
    clearCalls() {
      db.calls = []
    }
  }

  function makeBuilder(table: string) {
    let op: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select'
    let payload: unknown = null
    let selectCols: string | null = null
    let filters: Filter[] = []
    let orders: Order[] = []
    let conflict = 'id'
    let mode: 'many' | 'maybeSingle' | 'single' = 'many'

    const project = (row: AnyRow): AnyRow => {
      if (!selectCols || selectCols === '*') return { ...row }
      const cols = selectCols
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean)
      const out: AnyRow = {}
      for (const col of cols) out[col] = row[col]
      return out
    }

    const finish = (rows: AnyRow[], includeData: boolean) => {
      if (!includeData) return { data: null, error: null }
      if (mode === 'single') {
        if (rows.length !== 1) {
          return {
            data: null,
            error: {
              code: 'PGRST116',
              message: 'JSON object requested, multiple (or no) rows returned'
            }
          }
        }
        return { data: project(rows[0]), error: null }
      }
      if (mode === 'maybeSingle') {
        return { data: rows.length > 0 ? project(rows[0]) : null, error: null }
      }
      return { data: rows.map(project), error: null }
    }

    const lostResponse = (result: { data: unknown; error: unknown }) => {
      if (op === 'select' || !db.nextLostResponse || result.error) return result
      db.nextLostResponse = false
      return {
        data: null,
        error: { kind: 'network', message: 'request failed before a response was received: lost' }
      }
    }

    const execute = () => lostResponse(run())

    const run = (): { data: unknown; error: unknown } => {
      db.calls.push({
        table,
        op,
        payload: clone(payload),
        filters: filters.map((f) => ({ ...f }))
      })

      const injected =
        db.nextError || db.tableErrors[table] || (op !== 'select' ? db.writeError : null)
      if (injected) {
        if (db.nextError) db.nextError = null
        return { data: null, error: { ...injected } }
      }

      if (!db.tables[table]) {
        return {
          data: null,
          error: { code: '42P01', message: `relation "${table}" does not exist` }
        }
      }

      const all = db.tables[table]
      const owner = db.ownerId
      const ownerRows = () => all.filter((r) => owner !== null && r.owner_id === owner)
      const matches = (row: AnyRow) =>
        filters.every((f) => (f.op === 'eq' ? row[f.col] === f.value : row[f.col] !== f.value))

      if (op === 'select') {
        let rows = ownerRows().filter(matches)
        if (orders.length > 0) {
          rows = [...rows].sort((a, b) => {
            for (const o of orders) {
              const av = a[o.col]
              const bv = b[o.col]
              if (av === bv) continue
              const cmp = av > bv ? 1 : -1
              return o.ascending ? cmp : -cmp
            }
            return 0
          })
        }
        return finish(rows, true)
      }

      if (owner === null) {
        return { data: null, error: { code: '28000', message: 'not authenticated' } }
      }

      if (op === 'insert') {
        const input = asArray(payload as AnyRow | AnyRow[])
        const prepared = input.map((row) => ({
          ...row,
          owner_id: row.owner_id ?? owner
        }))
        // 唯一约束：user_preferences 以 owner_id 为主键，其余表以 (owner_id, id) 为主键
        const keys = new Set(
          table === 'user_preferences'
            ? all.map((r) => String(r.owner_id))
            : all.map((r) => `${r.owner_id}::${r.id}`)
        )
        for (const row of prepared) {
          const key =
            table === 'user_preferences' ? String(row.owner_id) : `${row.owner_id}::${row.id}`
          if (keys.has(key)) {
            return {
              data: null,
              error: { code: '23505', message: 'duplicate key value violates unique constraint' }
            }
          }
          keys.add(key)
        }
        all.push(...prepared)
        return finish(prepared, selectCols !== null)
      }

      if (op === 'upsert') {
        const input = asArray(payload as AnyRow | AnyRow[])
        const saved: AnyRow[] = []
        for (const raw of input) {
          const row = { ...raw, owner_id: raw.owner_id ?? owner }
          const keyValue = row[conflict]
          const existing = all.find((r) => r.owner_id === owner && r[conflict] === keyValue)
          if (existing) {
            Object.assign(existing, row)
            saved.push(existing)
          } else {
            all.push(row)
            saved.push(row)
          }
        }
        return finish(saved, selectCols !== null)
      }

      if (op === 'update') {
        const patch = clone(payload as AnyRow)
        const updated: AnyRow[] = []
        for (const row of ownerRows()) {
          if (!matches(row)) continue
          Object.assign(row, patch)
          updated.push(row)
        }
        return finish(updated, selectCols !== null)
      }

      // delete
      const removed: AnyRow[] = []
      for (let i = all.length - 1; i >= 0; i--) {
        const row = all[i]
        if (row.owner_id === owner && matches(row)) {
          removed.push(row)
          all.splice(i, 1)
        }
      }
      return finish(removed, selectCols !== null)
    }

    const builder: any = {
      select(cols = '*') {
        selectCols = cols
        return builder
      },
      insert(rows: AnyRow | AnyRow[]) {
        op = 'insert'
        payload = rows
        return builder
      },
      update(patch: AnyRow) {
        op = 'update'
        payload = patch
        return builder
      },
      upsert(rows: AnyRow | AnyRow[], opts?: { onConflict?: string }) {
        op = 'upsert'
        payload = rows
        conflict = opts?.onConflict ?? 'id'
        return builder
      },
      delete() {
        op = 'delete'
        return builder
      },
      eq(col: string, value: unknown) {
        filters.push({ col, op: 'eq', value })
        return builder
      },
      neq(col: string, value: unknown) {
        filters.push({ col, op: 'neq', value })
        return builder
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orders.push({ col, ascending: opts?.ascending !== false })
        return builder
      },
      maybeSingle() {
        mode = 'maybeSingle'
        return builder
      },
      single() {
        mode = 'single'
        return builder
      },
      then(resolve: (v: any) => unknown, reject?: (e: unknown) => unknown) {
        return Promise.resolve(db.gate)
          .then(() =>
            op !== 'select' && db.latency > 0
              ? new Promise((wait) => setTimeout(wait, db.latency))
              : undefined
          )
          .then(() => execute())
          .then(resolve, reject)
      },
      catch(reject: (e: unknown) => unknown) {
        return builder.then(undefined, reject)
      },
      finally(fn?: () => void) {
        return builder.then(
          (v: any) => {
            fn?.()
            return v
          },
          (e: unknown) => {
            fn?.()
            throw e
          }
        )
      }
    }

    return builder
  }

  return Object.assign(db, {
    from(table: string) {
      return makeBuilder(table)
    }
  })
}

export type FakeDb = ReturnType<typeof createFakeDb>

export function createFakeAuth() {
  const auth = {
    session: null as AnyRow | null,
    listeners: [] as Array<(event: string, session: AnyRow | null) => void>,
    sentOtp: [] as AnyRow[],
    verifyOtpCalls: [] as AnyRow[],
    getSessionCalls: 0,
    signOutCalls: 0,
    sendOtpError: null as FakeError | null,
    verifyOtpError: null as FakeError | null,
    nextVerificationId: 'vid-1',
    existingUser: false,
    nextUserOverride: null as AnyRow | null,

    emit(event: string, session: AnyRow | null = auth.session) {
      for (const cb of [...auth.listeners]) cb(event, session)
    },

    signInAs(user: AnyRow) {
      auth.session = { user }
      auth.emit('SIGNED_IN', auth.session)
    },

    async getSession() {
      auth.getSessionCalls += 1
      return { data: auth.session, error: null }
    },

    onAuthStateChange(cb: (event: string, session: AnyRow | null) => void) {
      auth.listeners.push(cb)
      cb('INITIAL_SESSION', auth.session)
      return {
        data: {
          subscription: {
            unsubscribe() {
              const idx = auth.listeners.indexOf(cb)
              if (idx !== -1) auth.listeners.splice(idx, 1)
            }
          }
        }
      }
    },

    async sendOtp(params: AnyRow) {
      auth.sentOtp.push({ ...params })
      if (auth.sendOtpError) return { data: null, error: auth.sendOtpError }
      return {
        data: { verificationId: auth.nextVerificationId, isExistingUser: auth.existingUser },
        error: null
      }
    },

    async verifyOtp(params: AnyRow) {
      auth.verifyOtpCalls.push({ ...params })
      if (auth.verifyOtpError) return { data: null, error: auth.verifyOtpError }
      // 真实 SDK 返回的会话 user 只有 id，不含邮箱/手机号（登录标识需另行缓存）
      const user = auth.nextUserOverride ?? { id: 'user-1' }
      auth.nextUserOverride = null
      auth.session = { user }
      auth.emit('SIGNED_IN', auth.session)
      return { data: auth.session, error: null }
    },

    async signOut() {
      auth.signOutCalls += 1
      auth.session = null
      auth.emit('SIGNED_OUT', null)
      return { error: null }
    }
  }

  return auth
}

export type FakeAuth = ReturnType<typeof createFakeAuth>
