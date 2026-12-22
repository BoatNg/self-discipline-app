import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { CloudSession, CloudUser } from '@tencent-ai/workbuddy-cloud-sdk'
import { cloud, toFriendlyMessage } from '@/utils/cloud'
import { useUrgeStore } from './useUrgeStore'
import { useItemStore } from './useItemStore'

export interface CloudUserInfo {
  id: string
  name?: string
  phone?: string
  email?: string
  avatarUrl?: string
}

export type OtpChannel = 'phone' | 'email'

/** 只缓存「上次登录用的账号标识 + 用户 ID」用于设置页展示，不是业务数据 */
const LOGIN_TARGET_KEY = 'yinian:login-target'

interface CachedLoginTarget {
  userId: string
  channel: OtpChannel
  target: string
}

function getStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function readLoginTarget(): CachedLoginTarget | null {
  try {
    const raw = getStorage()?.getItem(LOGIN_TARGET_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CachedLoginTarget> | null
    if (
      parsed &&
      typeof parsed.userId === 'string' &&
      (parsed.channel === 'phone' || parsed.channel === 'email') &&
      typeof parsed.target === 'string'
    ) {
      return { userId: parsed.userId, channel: parsed.channel, target: parsed.target }
    }
  } catch {
    // 读取失败按无缓存处理
  }
  return null
}

interface PendingOtp {
  channel: OtpChannel
  /** 发码时使用的手机号或邮箱，验码时必须与之一致 */
  target: string
  verificationId: string
  isExistingUser: boolean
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
 * 登录态 + 云端数据加载编排。
 * 不做持久化 —— 会话由 SDK 自己保管，业务数据全部在云端表里，
 * 登录后通过 useUrgeStore().loadFromCloud() 拉取。
 */
export const useCloudStore = defineStore('cloud', () => {
  const user = ref<CloudUserInfo | null>(null)
  const initialized = ref(false)
  const initializing = ref(false)
  const signingIn = ref(false)
  const sending = ref(false)
  const authError = ref<string | null>(null)
  const pendingOtp = ref<PendingOtp | null>(null)
  const loginTarget = ref<CachedLoginTarget | null>(readLoginTarget())

  let initPromise: Promise<void> | null = null
  let loadPromise: Promise<void> | null = null
  let authListenerBound = false

  function writeLoginTarget(userId: string, channel: OtpChannel, target: string) {
    loginTarget.value = { userId, channel, target }
    try {
      getStorage()?.setItem(LOGIN_TARGET_KEY, JSON.stringify(loginTarget.value))
    } catch {
      // 隐私模式写入失败不影响登录
    }
  }

  function clearLoginTarget() {
    loginTarget.value = null
    try {
      getStorage()?.removeItem(LOGIN_TARGET_KEY)
    } catch {
      // 忽略
    }
  }

  const isSignedIn = computed(() => !!user.value)
  const displayName = computed(() => {
    if (!user.value) return ''
    if (user.value.name) return user.value.name
    const cached =
      loginTarget.value && loginTarget.value.userId === user.value.id ? loginTarget.value : null
    const phone =
      user.value.phone || (cached?.channel === 'phone' ? cached.target : undefined)
    if (phone) {
      return phone.replace(/^(\+?86)?(\d{3})\d{4}(\d{4})$/, '$1$2****$3')
    }
    const email = user.value.email || (cached?.channel === 'email' ? cached.target : undefined)
    if (email) return email
    return '已登录用户'
  })

  function applySession(session: CloudSession | null | undefined) {
    user.value = mapUser(session?.user)
  }

  /** 登录后加载当前用户云端业务数据（并发调用会复用同一次加载） */
  async function ensureDataLoaded(): Promise<void> {
    if (!user.value) return
    const urgeStore = useUrgeStore()
    const itemStore = useItemStore()
    if (urgeStore.loaded && itemStore.loaded) return
    if (!loadPromise) {
      loadPromise = Promise.all([
        urgeStore.loaded ? Promise.resolve() : urgeStore.loadFromCloud(),
        itemStore.loaded ? Promise.resolve() : itemStore.loadFromCloud()
      ])
        .then(() => undefined)
        .finally(() => {
          loadPromise = null
        })
    }
    await loadPromise
  }

  function resetAllStores() {
    useUrgeStore().reset()
    useItemStore().reset()
  }

  function bindAuthListener() {
    if (authListenerBound) return
    authListenerBound = true
    cloud.auth.onAuthStateChange((event, nextSession) => {
      const prevId = user.value?.id ?? null
      const nextId = nextSession?.user?.id ?? null

      if (!nextSession || !nextId) {
        applySession(null)
        pendingOtp.value = null
        loadPromise = null
        resetAllStores()
        return
      }

      if (prevId !== nextId) {
        applySession(nextSession)
        loadPromise = null
        resetAllStores()
      } else {
        applySession(nextSession)
      }

      if (event === 'SIGNED_IN') {
        void ensureDataLoaded().catch((err) => {
          useUrgeStore().loadingError = (err as Error).message || '加载云端数据失败'
        })
      }
    })
  }

  async function init(): Promise<void> {
    if (initPromise) return initPromise
    initPromise = (async () => {
      initializing.value = true
      try {
        bindAuthListener()
        const { data: session } = await cloud.auth.getSession()
        applySession(session ?? null)
        if (session) {
          try {
            await ensureDataLoaded()
          } catch (err) {
            console.warn('[云端] 加载用户数据失败:', (err as Error).message)
          }
        }
      } finally {
        initializing.value = false
        initialized.value = true
      }
    })()
    return initPromise
  }

  /** 发送验证码（手机号短信 / 邮箱验证码） */
  async function sendOtpCode(channel: OtpChannel, target: string): Promise<void> {
    authError.value = null
    sending.value = true
    try {
      const credentials = channel === 'phone' ? { phone: target } : { email: target }
      const { data, error } = await cloud.auth.sendOtp(credentials)
      if (error) throw new Error(toFriendlyMessage(error, '发送验证码失败，请稍后重试'))
      pendingOtp.value = {
        channel,
        target,
        verificationId: data.verificationId,
        isExistingUser: data.isExistingUser
      }
    } catch (err) {
      authError.value = (err as Error).message || '发送验证码失败，请稍后重试'
      throw err
    } finally {
      sending.value = false
    }
  }

  /** 提交验证码完成登录 / 注册，并加载云端数据 */
  async function verifyOtpCode(
    channel: OtpChannel,
    target: string,
    token: string
  ): Promise<void> {
    authError.value = null
    const pending = pendingOtp.value
    if (!pending || pending.channel !== channel || pending.target !== target) {
      const message = '请先获取当前账号的验证码'
      authError.value = message
      throw new Error(message)
    }
    const code = token.trim()
    if (!code) {
      const message = '请输入验证码'
      authError.value = message
      throw new Error(message)
    }

    signingIn.value = true
    try {
      const base = {
        verificationId: pending.verificationId,
        isExistingUser: pending.isExistingUser,
        token: code
      }
      const params =
        channel === 'phone' ? { ...base, phone: pending.target } : { ...base, email: pending.target }
      const { data, error } = await cloud.auth.verifyOtp(params)
      if (error) throw new Error(toFriendlyMessage(error, '验证码验证失败，请重试'))

      const verifiedUserId = data?.user?.id
      if (verifiedUserId) writeLoginTarget(verifiedUserId, pending.channel, pending.target)

      pendingOtp.value = null
      const prevId = user.value?.id ?? null
      const nextId = data.user?.id ?? null
      if (prevId !== nextId) {
        applySession(data)
        resetAllStores()
        loadPromise = null
      } else {
        applySession(data)
      }
      await ensureDataLoaded()
    } catch (err) {
      authError.value = (err as Error).message || '登录失败，请重试'
      throw err
    } finally {
      signingIn.value = false
    }
  }

  async function signOut(): Promise<void> {
    try {
      await cloud.auth.signOut()
    } finally {
      pendingOtp.value = null
      loadPromise = null
      clearLoginTarget()
      applySession(null)
      resetAllStores()
    }
  }

  return {
    user,
    isSignedIn,
    displayName,
    initialized,
    initializing,
    signingIn,
    sending,
    authError,
    pendingOtp,
    init,
    ensureDataLoaded,
    sendOtpCode,
    verifyOtpCode,
    signOut
  }
})
