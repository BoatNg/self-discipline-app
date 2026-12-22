import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  getTaskCompletedDays as calcTaskCompletedDays,
  getTaskOutcome as calcTaskOutcome,
  getTaskPlanDays as calcTaskPlanDays,
  getTaskPhase as calcTaskPhase,
  getTaskTargetDays as calcTaskTargetDays
} from '@/utils/taskStatus'
import type {
  Task,
  UrgeLog,
  InterventionType,
  Outcome,
  TaskStats,
  TaskType,
  PeriodType,
  CheckInRecord,
  EmotionIntensity
} from '@/types'
import { DUMP_OPTIONS } from '@/constants/dumpOptions'
import {
  clearUserCloudData,
  deleteCheckInRow,
  deleteTaskCascade,
  deleteUrgeLogRow,
  fetchUserCloudData,
  insertCheckInRecord,
  insertTask,
  insertUrgeLog,
  saveRecentDumpInputs,
  updateTaskRow,
  updateUrgeLogRow
} from '@/services/cloudData'
import {
  generateCalendarData,
  getTaskProgresses,
  calculateTaskDayStatus,
  calculateTaskStreak
} from '@/utils/streakCalculator'
import {
  generateWeekViewData,
  getPreviousWeekStart,
  getNextWeekStart,
  formatWeekRange
} from '@/utils/weekCalendar'
import {
  generateMonthViewData,
  getPreviousMonthStart,
  getNextMonthStart,
  formatMonthText
} from '@/utils/monthCalendar'

/** 生成只含数字的实体 ID：保留原有按 ID 大小排序的语义，同时降低同毫秒碰撞概率 */
function createEntityId(): string {
  return `${Date.now()}${Math.floor(Math.random() * 900 + 100)}`
}

/**
 * 业务数据全部存云端：登录后由 loadFromCloud() 拉取，
 * 每个写操作先调云端接口，成功后再更新内存状态；不再使用 localStorage 持久化。
 */
export const useUrgeStore = defineStore('urge', () => {
  const tasks = ref<Task[]>([])
  const urgeLogs = ref<UrgeLog[]>([])
  const checkInRecords = ref<CheckInRecord[]>([])
  const recentDumpInputs = ref<string[]>([])
  // 倾诉选项是内置固定列表，不再存云端、不支持用户增删改
  const dumpOptions = computed(() => DUMP_OPTIONS)

  // 云端加载状态
  const loaded = ref(false)
  const loading = ref(false)
  const loadingError = ref<string | null>(null)

  const currentInterventionType = ref<InterventionType | null>(null)
  const isInIntervention = ref(false)
  const currentInterventionStartTime = ref<number | null>(null)
  const currentUrgeLogId = ref<string | null>(null)

  // 周视图相关状态
  const currentWeekStart = ref<Date>(new Date())

  // 月视图相关状态
  const currentMonthStart = ref<Date>(new Date())

  const todayCount = computed(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayTimestamp = today.getTime()

    return urgeLogs.value.filter((log) => {
      const logDate = new Date(log.timestamp)
      logDate.setHours(0, 0, 0, 0)
      return logDate.getTime() >= todayTimestamp
    }).length
  })

  const todayToolUsage = computed(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayTimestamp = today.getTime()

    return urgeLogs.value.filter((log) => {
      const logDate = new Date(log.timestamp)
      logDate.setHours(0, 0, 0, 0)
      return logDate.getTime() >= todayTimestamp && log.isCompleted
    }).length
  })

  const recentTasks = computed(() => {
    const taskAssociations = urgeLogs.value
      .filter((log) => log.taskId && log.taskId !== '')
      .map((log) => ({
        taskId: log.taskId!,
        timestamp: log.timestamp
      }))
      .sort((a, b) => b.timestamp - a.timestamp)

    const uniqueTasks = []
    const seenTaskIds = new Set<string>()

    for (const association of taskAssociations) {
      if (!seenTaskIds.has(association.taskId)) {
        seenTaskIds.add(association.taskId)
        const task = tasks.value.find((t) => t.id === association.taskId)
        if (task) {
          uniqueTasks.push(task)
        }
      }
    }

    if (uniqueTasks.length < 5) {
      const recentCreatedTasks = [...tasks.value]
        .sort((a, b) => parseInt(b.id) - parseInt(a.id))
        .filter((task) => !seenTaskIds.has(task.id))
        .slice(0, 5 - uniqueTasks.length)

      uniqueTasks.push(...recentCreatedTasks)
    }

    return uniqueTasks.slice(0, 5)
  })

  const taskStats = computed(() => {
    const statsMap = new Map<string, TaskStats>()

    tasks.value.forEach((task) => {
      statsMap.set(task.id, {
        taskId: task.id,
        taskName: task.name,
        associationCount: 0,
        resistedCount: 0,
        relapsedCount: 0,
        successRate: 0,
        lastAssociatedAt: undefined
      })
    })

    urgeLogs.value.forEach((log) => {
      if (log.taskId && log.taskId !== '') {
        const stat = statsMap.get(log.taskId)
        if (stat) {
          stat.associationCount++

          if (log.outcome === 'resisted') {
            stat.resistedCount++
          } else if (log.outcome === 'relapsed') {
            stat.relapsedCount++
          }

          if (!stat.lastAssociatedAt || log.timestamp > stat.lastAssociatedAt) {
            stat.lastAssociatedAt = log.timestamp
          }
        }
      }
    })

    statsMap.forEach((stat) => {
      const totalOutcomes = stat.resistedCount + stat.relapsedCount
      if (totalOutcomes > 0) {
        stat.successRate = Math.round((stat.resistedCount / totalOutcomes) * 100)
      }
    })

    return Array.from(statsMap.values())
  })

  const getTaskStats = (taskId: string) => {
    return taskStats.value.find((stat) => stat.taskId === taskId)
  }

  const getTodayDateKey = () => {
    const today = new Date()
    return `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`
  }

  const hasCheckedInToday = (taskId: string) => {
    const todayKey = getTodayDateKey()
    return checkInRecords.value.some(
      (record) => record.taskId === taskId && record.dateKey === todayKey && record.isCompleted
    )
  }

  const getTaskPhase = (task: Task) => calcTaskPhase(task)

  const getTaskOutcome = (task: Task) =>
    calcTaskOutcome(task, urgeLogs.value, checkInRecords.value)

  const getTaskPlanDays = (task: Task) => calcTaskPlanDays(task)

  const getTaskTargetDays = (task: Task) => calcTaskTargetDays(task)

  const getTaskCompletedDays = (task: Task) => calcTaskCompletedDays(task, checkInRecords.value)

  const isTaskExpired = (task: Task) => getTaskPhase(task) === 'ENDED'

  const isTaskActive = (task: Task) => getTaskPhase(task) === 'ACTIVE'

  const getTaskCheckIns = (taskId: string) => {
    return checkInRecords.value.filter((record) => record.taskId === taskId)
  }

  const getTodayCheckIns = () => {
    const todayKey = getTodayDateKey()
    return checkInRecords.value.filter((record) => record.dateKey === todayKey)
  }

  const activeTasks = computed(() => {
    return tasks.value.filter((task) => task.isEnabled && !isTaskExpired(task))
  })

  const expiredTasks = computed(() => {
    return tasks.value.filter((task) => isTaskExpired(task))
  })

  const activeDontWantTasks = computed(() => {
    return tasks.value.filter(
      (task) => task.type === 'DONT_WANT' && task.isEnabled && isTaskActive(task)
    )
  })

  const todayCheckInCount = computed(() => {
    return getTodayCheckIns().filter((record) => record.isCompleted).length
  })

  const todayDoWantCompletionRate = computed(() => {
    const todayDoWantTasks = tasks.value.filter(
      (task) => task.type === 'DO_WANT' && task.isEnabled && isTaskActive(task)
    )
    if (todayDoWantTasks.length === 0) return 0

    let completedToday = 0

    todayDoWantTasks.forEach((task) => {
      if (hasCheckedInToday(task.id)) {
        completedToday++
      }
    })

    return Math.round((completedToday / todayDoWantTasks.length) * 100)
  })

  const taskProgresses = computed(() => {
    return getTaskProgresses(tasks.value, urgeLogs.value, checkInRecords.value)
  })

  const calendarData = computed(() => {
    return generateCalendarData(tasks.value, urgeLogs.value, checkInRecords.value, 30)
  })

  const weekViewData = computed(() => {
    return generateWeekViewData(
      tasks.value,
      urgeLogs.value,
      checkInRecords.value,
      currentWeekStart.value
    )
  })

  const currentWeekRangeText = computed(() => {
    return formatWeekRange(weekViewData.value.weekStartDate, weekViewData.value.weekEndDate)
  })

  const goToPreviousWeek = () => {
    currentWeekStart.value = getPreviousWeekStart(currentWeekStart.value)
  }

  const goToNextWeek = () => {
    currentWeekStart.value = getNextWeekStart(currentWeekStart.value)
  }

  const goToCurrentWeek = () => {
    currentWeekStart.value = new Date()
  }

  const monthViewData = computed(() => {
    return generateMonthViewData(
      tasks.value,
      urgeLogs.value,
      checkInRecords.value,
      currentMonthStart.value
    )
  })

  const currentMonthText = computed(() => {
    return formatMonthText(monthViewData.value.year, monthViewData.value.month)
  })

  const goToPreviousMonth = () => {
    currentMonthStart.value = getPreviousMonthStart(currentMonthStart.value)
  }

  const goToNextMonth = () => {
    currentMonthStart.value = getNextMonthStart(currentMonthStart.value)
  }

  const goToCurrentMonth = () => {
    currentMonthStart.value = new Date()
  }

  const getTaskStreak = (taskId: string) => {
    const task = tasks.value.find((t) => t.id === taskId)
    if (!task) return 0

    return calculateTaskStreak(task, new Date(), urgeLogs.value, checkInRecords.value)
  }

  const getTaskDayStatus = (taskId: string, date: Date) => {
    const task = tasks.value.find((t) => t.id === taskId)
    if (!task) return null

    return calculateTaskDayStatus(task, date, urgeLogs.value, checkInRecords.value)
  }

  // ============ 云端加载 / 重置 ============

  async function loadFromCloud() {
    loading.value = true
    loadingError.value = null
    try {
      const data = await fetchUserCloudData()
      tasks.value = data.tasks
      urgeLogs.value = data.urgeLogs
      checkInRecords.value = data.checkInRecords
      recentDumpInputs.value = data.recentDumpInputs
      loaded.value = true
    } catch (err) {
      loadingError.value = (err as Error).message || '加载云端数据失败'
      throw err
    } finally {
      loading.value = false
    }
  }

  function resetInterventionState() {
    currentInterventionType.value = null
    isInIntervention.value = false
    currentInterventionStartTime.value = null
    currentUrgeLogId.value = null
  }

  function reset() {
    tasks.value = []
    urgeLogs.value = []
    checkInRecords.value = []
    recentDumpInputs.value = []
    loaded.value = false
    loading.value = false
    loadingError.value = null
    resetInterventionState()
  }

  async function clearAllData() {
    await clearUserCloudData()
    tasks.value = []
    urgeLogs.value = []
    checkInRecords.value = []
    recentDumpInputs.value = []
    resetInterventionState()
    // 重新加载以恢复干净的云端状态
    await loadFromCloud()
  }

  function findCurrentLog(): UrgeLog | undefined {
    if (currentUrgeLogId.value) {
      const found = urgeLogs.value.find((log) => log.id === currentUrgeLogId.value)
      if (found) return found
    }
    return urgeLogs.value[0]
  }

  // ============ 任务 ============

  const addTask = async (
    name: string,
    type: TaskType = 'DONT_WANT',
    startDate?: number,
    endDate?: number,
    periodType?: PeriodType,
    customDays?: number,
    targetCompletion?: number
  ): Promise<Task> => {
    const now = Date.now()
    const defaultStartDate = now
    const defaultEndDate = now + 29 * 24 * 60 * 60 * 1000

    const newTask: Task = {
      id: createEntityId(),
      name,
      type,
      isEnabled: true,
      startDate: startDate || defaultStartDate,
      endDate: endDate || defaultEndDate,
      periodType: periodType || 'DAILY',
      customDays,
      targetCompletion
    }
    await insertTask(newTask)
    tasks.value.push(newTask)
    return newTask
  }

  const toggleTask = async (id: string) => {
    const task = tasks.value.find((t) => t.id === id)
    if (!task || getTaskPhase(task) === 'ENDED') return
    const next = !task.isEnabled
    await updateTaskRow(id, { isEnabled: next })
    task.isEnabled = next
  }

  const deleteTask = async (id: string) => {
    await deleteTaskCascade(id)
    tasks.value = tasks.value.filter((task) => task.id !== id)
    urgeLogs.value = urgeLogs.value.filter((log) => log.taskId !== id)
    checkInRecords.value = checkInRecords.value.filter((record) => record.taskId !== id)
  }

  // ============ 冲动干预 ============

  const startIntervention = async (
    interventionType: InterventionType | null,
    urgeId?: string
  ): Promise<UrgeLog> => {
    let urgeLog: UrgeLog | undefined

    if (urgeId) {
      urgeLog = urgeLogs.value.find((log) => log.id === urgeId)
    }

    if (urgeLog) {
      await updateUrgeLogRow(urgeLog.id, {
        assignedIntervention: interventionType,
        isCompleted: false,
        outcome: null
      })
      urgeLog.assignedIntervention = interventionType
      urgeLog.isCompleted = false
      urgeLog.outcome = null
    } else {
      urgeLog = {
        id: urgeId || createEntityId(),
        timestamp: Date.now(),
        assignedIntervention: interventionType,
        isCompleted: false,
        outcome: null
      }
      await insertUrgeLog(urgeLog)
      urgeLogs.value.unshift(urgeLog)
    }

    isInIntervention.value = true
    currentInterventionType.value = interventionType
    currentInterventionStartTime.value = Date.now()
    currentUrgeLogId.value = urgeLog.id

    return urgeLog
  }

  const assignIntervention = async (urgeLogId: string, type: InterventionType) => {
    const log = urgeLogs.value.find((item) => item.id === urgeLogId)
    await updateUrgeLogRow(urgeLogId, { assignedIntervention: type })
    if (log) log.assignedIntervention = type
    if (currentUrgeLogId.value === urgeLogId) currentInterventionType.value = type
  }

  const associateTask = async (urgeLogId: string, taskId: string) => {
    const log = urgeLogs.value.find((item) => item.id === urgeLogId)
    await updateUrgeLogRow(urgeLogId, { taskId })
    if (log) log.taskId = taskId
  }

  const markInterventionCompleted = async () => {
    const log = findCurrentLog()
    if (!log) return
    await updateUrgeLogRow(log.id, { isCompleted: true })
    log.isCompleted = true
  }

  const setTriggerReason = async (reason: string) => {
    const log = findCurrentLog()
    if (!log) return
    await updateUrgeLogRow(log.id, { triggerReason: reason })
    log.triggerReason = reason
  }

  const setCognitiveTag = async (tag: string) => {
    const log = findCurrentLog()
    if (!log) return
    await updateUrgeLogRow(log.id, { cognitiveTag: tag })
    log.cognitiveTag = tag
  }

  const setEmotionTag = async (tag: string) => {
    const log = findCurrentLog()
    if (!log) return
    await updateUrgeLogRow(log.id, { emotionTag: tag })
    log.emotionTag = tag
  }

  const setEmotionIntensity = async (intensity: EmotionIntensity) => {
    const log = findCurrentLog()
    if (!log) return
    await updateUrgeLogRow(log.id, { emotionIntensity: intensity })
    log.emotionIntensity = intensity
  }

  const completeIntervention = async (outcome: Outcome, taskId?: string) => {
    const log = findCurrentLog()
    if (log) {
      await updateUrgeLogRow(log.id, { outcome, taskId: taskId ?? null })
      log.outcome = outcome
      log.taskId = taskId ?? undefined
    }
    resetInterventionState()
  }

  const cancelIntervention = async () => {
    const log = findCurrentLog()
    if (log && log.isCompleted) {
      await updateUrgeLogRow(log.id, { isCompleted: false })
      log.isCompleted = false
    }
    resetInterventionState()
  }

  const deleteUrgeLog = async (id: string) => {
    await deleteUrgeLogRow(id)
    urgeLogs.value = urgeLogs.value.filter((log) => log.id !== id)
  }

  // ============ 打卡 ============

  const checkIn = async (taskId: string): Promise<CheckInRecord> => {
    const task = tasks.value.find((t) => t.id === taskId)
    if (!task) {
      throw new Error('任务不存在')
    }

    if (!isTaskActive(task)) {
      throw new Error('任务不在有效期内')
    }

    if (hasCheckedInToday(taskId)) {
      throw new Error('今日已打卡')
    }

    const checkInRecord: CheckInRecord = {
      id: createEntityId(),
      taskId,
      timestamp: Date.now(),
      isCompleted: true,
      dateKey: getTodayDateKey()
    }

    await insertCheckInRecord(checkInRecord)
    checkInRecords.value.push(checkInRecord)
    return checkInRecord
  }

  const deleteCheckInRecord = async (id: string) => {
    await deleteCheckInRow(id)
    checkInRecords.value = checkInRecords.value.filter((record) => record.id !== id)
  }

  // ============ 最近倾诉输入 ============

  const rememberDumpInput = async (text: string) => {
    const value = text.trim()
    if (!value) return
    const next = [value, ...recentDumpInputs.value.filter((t) => t !== value)].slice(0, 5)
    await saveRecentDumpInputs(next)
    recentDumpInputs.value = next
  }

  return {
    tasks,
    urgeLogs,
    checkInRecords,
    dumpOptions,
    recentDumpInputs,
    loaded,
    loading,
    loadingError,
    currentInterventionType,
    isInIntervention,
    currentInterventionStartTime,
    todayCount,
    todayToolUsage,
    recentTasks,
    taskStats,
    activeTasks,
    expiredTasks,
    activeDontWantTasks,
    todayCheckInCount,
    todayDoWantCompletionRate,
    taskProgresses,
    calendarData,
    currentWeekStart,
    weekViewData,
    currentWeekRangeText,
    goToPreviousWeek,
    goToNextWeek,
    goToCurrentWeek,
    currentMonthStart,
    monthViewData,
    currentMonthText,
    goToPreviousMonth,
    goToNextMonth,
    goToCurrentMonth,
    addTask,
    toggleTask,
    startIntervention,
    assignIntervention,
    associateTask,
    markInterventionCompleted,
    setTriggerReason,
    setCognitiveTag,
    rememberDumpInput,
    setEmotionTag,
    setEmotionIntensity,
    completeIntervention,
    cancelIntervention,
    deleteTask,
    getTaskStats,
    getTaskCheckIns,
    getTodayCheckIns,
    hasCheckedInToday,
    getTaskPhase,
    getTaskOutcome,
    getTaskPlanDays,
    getTaskTargetDays,
    getTaskCompletedDays,
    isTaskExpired,
    isTaskActive,
    checkIn,
    getTaskStreak,
    getTaskDayStatus,
    deleteUrgeLog,
    deleteCheckInRecord,
    loadFromCloud,
    reset,
    clearAllData
  }
})
