import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { CloudSession, CloudUser, OtpChallenge } from '@tencent-ai/workbuddy-cloud-sdk'
import { cloud, toFriendlyMessage } from '@/utils/cloud'
import {
  fetchCloudBackupSummary,
  fetchLatestCloudBackup,
  uploadBackupToCloud,
  type CloudBackupMeta
} from '@/utils/cloudBackup'
import { useUrgeStore } from './useUrgeStore'

export interface CloudUserInfo {
  id: string
  name?: string
  phone?: string
  email?: string
  avatarUrl?: string
}

interface PendingOtp {
  phone: string
  verificationId: string
  isExistingUser: boolean
}

const PHONE_PATTERN = /^1\d{10}$/

function mapUser(user: CloudUser | null | undefined): CloudUserInfo | null {
  if (!user) return null
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    avatarUrl: user.avatarUrl
  }
}

/**
 * 云同步状态：登录态 + 云端备份信息。
 * 不做持久化 —— 会话由 SDK 自己保管，云端信息每次启动重新拉取。
 */
export const useCloudStore = defineStore('cloud', () => {
  const user = ref<CloudUserInfo | null>(null)
  const initializing = ref(true)
  const signingIn = ref(false)
  const uploading = ref(false)
  const restoring = ref(false)
  const authError = ref<string | null>(null)

  const latestBackup = ref<CloudBackupMeta | null>(null)
  const backupCount = ref(0)
  const summaryLoaded = ref(false)

  const pendingOtp = ref<PendingOtp | null>(null)
  const codeSentTo = ref<string | null>(null)

  const isSignedIn = computed(() => !!user.value)
  const displayName = computed(() => {
    if (!user.value) return ''
    if (user.value.name) return user.value.name
    if (user.value.phone) return user.value.phone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2')
    if (user.value.email) return user.value.email
    return '已登录用户'
  })

  let initialized = false

  function applySession(session: CloudSession | null) {
    user.value = mapUser(session?.user)
    if (!session) {
      latestBackup.value = null
      backupCount.value = 0
      summaryLoaded.value = false
      pendingOtp.value = null
      codeSentTo.value = null
    }
  }

  async function refreshCloudSummary() {
    if (!user.value) {
      summaryLoaded.value = true
      return
    }
    try {
      const summary = await fetchCloudBackupSummary()
      latestBackup.value = summary.latest
      backupCount.value = summary.count
    } catch (err) {
      console.warn('[云端] 读取云端备份信息失败:', (err as Error).message)
    } finally {
      summaryLoaded.value = true
    }
  }

  async function init() {
    if (initialized) return
    initialized = true

    const { data: session } = await cloud.auth.getSession()
    applySession(session)

    cloud.auth.onAuthStateChange((_event, nextSession) => {
      applySession(nextSession)
      if (nextSession) void refreshCloudSummary()
    })

    initializing.value = false
    if (session) void refreshCloudSummary()
    else summaryLoaded.value = true
  }

  /** WorkBuddy 账号登录：同一标签页跳转，回调由应用启动时统一处理 */
  async function signInWithWorkBuddy() {
    authError.value = null
    signingIn.value = true
    try {
      const back = new URL(location.href)
      back.pathname = '/'
      for (const key of ['code', 'state', 'provider']) back.searchParams.delete(key)

      const { data, error } = await cloud.auth.signInWithOAuth({
        provider: 'workbuddy',
        redirectTo: back.toString()
      })
      if (error) throw new Error(toFriendlyMessage(error, '发起登录失败，请稍后重试'))
      location.assign(data.url)
    } catch (err) {
      authError.value = (err as Error).message
      signingIn.value = false
    }
  }

  /** 发送手机验证码：只发码，不验码 */
  async function sendLoginCode(phone: string): Promise<OtpChallenge> {
    authError.value = null
    const value = phone.trim()
    if (!PHONE_PATTERN.test(value)) {
      throw new Error('请输入正确的 11 位手机号')
    }

    const { data, error } = await cloud.auth.sendOtp({ phone: value })
    if (error || !data) throw new Error(toFriendlyMessage(error, '验证码发送失败，请稍后重试'))

    pendingOtp.value = {
      phone: value,
      verificationId: data.verificationId,
      isExistingUser: data.isExistingUser
    }
    codeSentTo.value = value
    return data
  }

  /** 用已发送的验证码完成登录（新用户自动注册，无需密码） */
  async function verifyLoginCode(phone: string, code: string) {
    authError.value = null
    const pending = pendingOtp.value
    const value = phone.trim()

    if (!pending || pending.phone !== value) {
      throw new Error('请先获取该手机号的验证码')
    }
    if (!code.trim()) {
      throw new Error('请输入验证码')
    }

    signingIn.value = true
    try {
      const { data, error } = await cloud.auth.verifyOtp({
        phone: pending.phone,
        verificationId: pending.verificationId,
        isExistingUser: pending.isExistingUser,
        token: code.trim()
      })
      if (error || !data) throw new Error(toFriendlyMessage(error, '验证码校验失败，请重试'))

      pendingOtp.value = null
      codeSentTo.value = null
      applySession(data as CloudSession)
      await refreshCloudSummary()
    } finally {
      signingIn.value = false
    }
  }

  async function signOut() {
    await cloud.auth.signOut()
    applySession(null)
  }

  function buildPayload() {
    const store = useUrgeStore()
    return {
      tasks: store.tasks,
      urgeLogs: store.urgeLogs,
      checkInRecords: store.checkInRecords,
      dumpOptions: store.dumpOptions,
      nians: store.nians
    }
  }

  /** 把当前本地数据上传为一条云端快照 */
  async function uploadCurrentData() {
    if (!user.value) throw new Error('请先登录后再上传')
    uploading.value = true
    try {
      const meta = await uploadBackupToCloud(buildPayload(), user.value.name ?? null)
      latestBackup.value = meta
      backupCount.value += 1
      summaryLoaded.value = true
      return meta
    } finally {
      uploading.value = false
    }
  }

  /** 读取云端最新快照（不落库，由调用方确认后再覆盖本地） */
  async function loadLatestFromCloud() {
    if (!user.value) throw new Error('请先登录后再恢复')
    return fetchLatestCloudBackup()
  }

  /** 用云端快照覆盖本地数据 */
  function applyCloudBackup(data: {
    tasks: ReturnType<typeof buildPayload>['tasks']
    urgeLogs: ReturnType<typeof buildPayload>['urgeLogs']
    checkInRecords: ReturnType<typeof buildPayload>['checkInRecords']
    dumpOptions?: ReturnType<typeof buildPayload>['dumpOptions']
    nians?: ReturnType<typeof buildPayload>['nians']
  }) {
    const store = useUrgeStore()
    store.tasks = data.tasks
    store.urgeLogs = data.urgeLogs
    store.checkInRecords = data.checkInRecords
    if (data.dumpOptions && data.dumpOptions.length > 0) {
      store.dumpOptions = data.dumpOptions
    }
    if (data.nians) {
      store.nians = data.nians
    }
  }

  return {
    user,
    isSignedIn,
    displayName,
    initializing,
    signingIn,
    uploading,
    restoring,
    authError,
    latestBackup,
    backupCount,
    summaryLoaded,
    codeSentTo,
    init,
    refreshCloudSummary,
    signInWithWorkBuddy,
    sendLoginCode,
    verifyLoginCode,
    signOut,
    uploadCurrentData,
    loadLatestFromCloud,
    applyCloudBackup
  }
})
