import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { CloudSession, CloudUser } from '@tencent-ai/workbuddy-cloud-sdk'
import { cloud, toFriendlyMessage } from '@/utils/cloud'
import {
  fetchCloudBackupSummary,
  fetchLatestCloudBackup,
  uploadBackupToCloud,
  type CloudBackupMeta
} from '@/utils/cloudBackup'
import { useUrgeStore } from './useUrgeStore'
import { currentShareCode } from '@/utils/shareCode'

export interface CloudUserInfo {
  id: string
  name?: string
  phone?: string
  email?: string
  avatarUrl?: string
}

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
 *
 * 登录方式只有一种：WorkBuddy 账号（OAuth 整页跳转，回调在 main.ts 启动时处理）。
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

  /**
   * WorkBuddy 账号登录：整页跳转到 WorkBuddy 授权页，
   * 授权完成后带 code 回到首页，由 main.ts 的 handleAuthRedirect 换取会话。
   */
  async function signInWithWorkBuddy() {
    authError.value = null
    signingIn.value = true
    try {
      // 回到首页，并保留 sharecode：托管方没有它就会拦成「链接不完整」
      const back = new URL(location.href)
      back.pathname = '/'
      back.hash = ''
      for (const key of ['code', 'state', 'provider']) back.searchParams.delete(key)
      if (!back.searchParams.has('sharecode')) {
        const code = currentShareCode()
        if (code) back.searchParams.set('sharecode', code)
      }

      const { data, error } = await cloud.auth.signInWithOAuth({
        provider: 'workbuddy',
        redirectTo: back.toString()
      })
      if (error) throw new Error(toFriendlyMessage(error, '发起登录失败，请稍后重试'))
      location.assign(data.url)
    } catch (err) {
      authError.value = (err as Error).message
      signingIn.value = false
      throw err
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
    init,
    refreshCloudSummary,
    signInWithWorkBuddy,
    signOut,
    uploadCurrentData,
    loadLatestFromCloud,
    applyCloudBackup
  }
})
