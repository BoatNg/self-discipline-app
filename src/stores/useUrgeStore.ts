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
  DumpOption,
  EmotionIntensity,
  Nian,
  NianMood
} from '@/types'

// 默认倾诉选项（从 DumpStep.vue 硬编码中提取）
const DEFAULT_DUMP_OPTIONS: DumpOption[] = [
  { id: '1', text: '深夜' },
  { id: '2', text: '早上起来' },
  { id: '3', text: '上厕所' },
  { id: '4', text: '上地铁前' },
  { id: '5', text: '下地铁后' },
  { id: '6', text: '聚餐' },
  { id: '7', text: '吃饭前' },
  { id: '8', text: '吃饱后' },
  { id: '9', text: '高强度工作后' },
  { id: '10', text: '身体疲劳' },
  { id: '11', text: '运动后' },
  { id: '12', text: '喝酒了' },
  { id: '13', text: '获得成就/解决难题后' },
  { id: '13-1', text: '正在进行复杂工作/任务' },
  { id: '14', text: '决定或行动前' },
  { id: '15', text: '压力大' },
  { id: '16', text: '有烦恼' },
  // { id: '17', text: '愧疚' },
  // { id: '18', text: '情绪上来' },
  { id: '19', text: '路过特定的地点' },
  { id: '20', text: '遇到某些人' },
  { id: '21', text: '特许许可，"明天再说"、"下午再说"...' },

  
]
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

export const useUrgeStore = defineStore(
  'urge',
  () => {
    const tasks = ref<Task[]>([])

    const urgeLogs = ref<UrgeLog[]>([])
    const checkInRecords = ref<CheckInRecord[]>([]) // 新增：打卡记录
    const dumpOptions = ref<DumpOption[]>([...DEFAULT_DUMP_OPTIONS]) // 倾诉选项
    const recentDumpInputs = ref<string[]>([]) // 最近五次倾诉输入
    const nians = ref<Nian[]>([])

    const sortedNians = computed(() => {
      return [...nians.value].sort((a, b) => b.timestamp - a.timestamp)
    })

    const recentNians = computed(() => {
      return sortedNians.value.slice(0, 3)
    })

    const currentInterventionType = ref<InterventionType | null>(null)
    const isInIntervention = ref(false)
    const currentInterventionStartTime = ref<number | null>(null)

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
      // 获取最近关联的任务（按关联时间倒序）
      const taskAssociations = urgeLogs.value
        .filter((log) => log.taskId && log.taskId !== '')
        .map((log) => ({
          taskId: log.taskId!,
          timestamp: log.timestamp
        }))
        .sort((a, b) => b.timestamp - a.timestamp)

      // 去重，保留每个任务的最新关联记录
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

      // 如果最近关联的任务不足，补充最近创建的任务
      if (uniqueTasks.length < 5) {
        const recentCreatedTasks = [...tasks.value]
          .sort((a, b) => parseInt(b.id) - parseInt(a.id)) // 按ID倒序（假设ID是时间戳）
          .filter((task) => !seenTaskIds.has(task.id))
          .slice(0, 5 - uniqueTasks.length)

        uniqueTasks.push(...recentCreatedTasks)
      }

      return uniqueTasks.slice(0, 5) // 最多返回5个任务
    })

    const taskStats = computed(() => {
      const statsMap = new Map<string, TaskStats>()

      // 初始化所有任务的统计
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

      // 计算统计信息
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

            // 更新最后关联时间
            if (!stat.lastAssociatedAt || log.timestamp > stat.lastAssociatedAt) {
              stat.lastAssociatedAt = log.timestamp
            }
          }
        }
      })

      // 计算成功率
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

    // 新增：获取今天的日期键
    const getTodayDateKey = () => {
      const today = new Date()
      return `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`
    }

    // 新增：检查今天是否已打卡
    const hasCheckedInToday = (taskId: string) => {
      const todayKey = getTodayDateKey()
      return checkInRecords.value.some(
        (record) => record.taskId === taskId && record.dateKey === todayKey && record.isCompleted
      )
    }

    // 任务阶段：未开始 / 进行中 / 已结束（按自然日判断，结束日当天仍可操作）
    const getTaskPhase = (task: Task) => calcTaskPhase(task)

    const getTaskOutcome = (task: Task) =>
      calcTaskOutcome(task, urgeLogs.value, checkInRecords.value)

    const getTaskPlanDays = (task: Task) => calcTaskPlanDays(task)

    const getTaskTargetDays = (task: Task) => calcTaskTargetDays(task)

    const getTaskCompletedDays = (task: Task) => calcTaskCompletedDays(task, checkInRecords.value)

    // 判断任务是否过期
    const isTaskExpired = (task: Task) => getTaskPhase(task) === 'ENDED'

    // 判断任务是否在有效期内
    const isTaskActive = (task: Task) => getTaskPhase(task) === 'ACTIVE'

    // 新增：获取任务打卡记录
    const getTaskCheckIns = (taskId: string) => {
      return checkInRecords.value.filter((record) => record.taskId === taskId)
    }

    // 新增：获取今日打卡记录
    const getTodayCheckIns = () => {
      const todayKey = getTodayDateKey()
      return checkInRecords.value.filter((record) => record.dateKey === todayKey)
    }

    // 新增：打卡核心逻辑
    const checkIn = (taskId: string) => {
      // 检查任务是否存在
      const task = tasks.value.find((t) => t.id === taskId)
      if (!task) {
        throw new Error('任务不存在')
      }

      // 检查任务是否在有效期内
      if (!isTaskActive(task)) {
        throw new Error('任务不在有效期内')
      }

      // 检查今天是否已打卡
      if (hasCheckedInToday(taskId)) {
        throw new Error('今日已打卡')
      }

      // 创建打卡记录
      const checkInRecord: CheckInRecord = {
        id: Date.now().toString(),
        taskId,
        timestamp: Date.now(),
        isCompleted: true,
        dateKey: getTodayDateKey()
      }

      // 保存记录
      checkInRecords.value.push(checkInRecord)
      return checkInRecord
    }

    // 活跃任务列表：启用且未结束（首页只展示未开始和进行中的任务）
    const activeTasks = computed(() => {
      return tasks.value.filter((task) => task.isEnabled && !isTaskExpired(task))
    })

    // 新增：获取过期任务列表
    const expiredTasks = computed(() => {
      return tasks.value.filter((task) => isTaskExpired(task))
    })

    // 可关联的「克」任务：启用且进行中，已结束/未开始的不再出现在干预结果里
    const activeDontWantTasks = computed(() => {
      return tasks.value.filter(
        (task) => task.type === 'DONT_WANT' && task.isEnabled && isTaskActive(task)
      )
    })

    // 新增：获取今日完成打卡数
    const todayCheckInCount = computed(() => {
      return getTodayCheckIns().filter((record) => record.isCompleted).length
    })

    // 新增：获取今日"我想要"任务完成率
    const todayDoWantCompletionRate = computed(() => {
      // 获取今天在有效期内且需要打卡的"我想要"类型的任务
      const todayDoWantTasks = tasks.value.filter(
        (task) => task.type === 'DO_WANT' && task.isEnabled && isTaskActive(task)
      )
      if (todayDoWantTasks.length === 0) return 0 // 没有今天需要打卡的"我想要"任务时显示0%

      let completedToday = 0

      todayDoWantTasks.forEach((task) => {
        if (hasCheckedInToday(task.id)) {
          completedToday++
        }
      })

      return Math.round((completedToday / todayDoWantTasks.length) * 100)
    })

    // 记录页升级相关计算属性
    const taskProgresses = computed(() => {
      return getTaskProgresses(tasks.value, urgeLogs.value, checkInRecords.value)
    })

    const calendarData = computed(() => {
      return generateCalendarData(tasks.value, urgeLogs.value, checkInRecords.value, 30)
    })

    // 周视图相关计算属性和方法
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

    // 月视图相关计算属性和方法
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

    // 获取单个任务的连续天数
    const getTaskStreak = (taskId: string) => {
      const task = tasks.value.find((t) => t.id === taskId)
      if (!task) return 0

      return calculateTaskStreak(task, new Date(), urgeLogs.value, checkInRecords.value)
    }

    // 获取单个任务在某天的状态
    const getTaskDayStatus = (taskId: string, date: Date) => {
      const task = tasks.value.find((t) => t.id === taskId)
      if (!task) return null

      return calculateTaskDayStatus(task, date, urgeLogs.value, checkInRecords.value)
    }

    const addTask = (
      name: string,
      type: TaskType = 'DONT_WANT',
      startDate?: number,
      endDate?: number,
      periodType?: PeriodType,
      customDays?: number,
      targetCompletion?: number
    ) => {
      const now = Date.now()
      const defaultStartDate = now
      const defaultEndDate = now + 29 * 24 * 60 * 60 * 1000 // 默认30天（含首尾）

      // 为"我不要"类型的任务设置默认周期类型
      const defaultPeriodType = type === 'DO_WANT' ? 'DAILY' : 'DAILY'

      const newTask: Task = {
        id: Date.now().toString(),
        name,
        type,
        isEnabled: true,
        startDate: startDate || defaultStartDate,
        endDate: endDate || defaultEndDate,
        periodType: periodType || defaultPeriodType,
        customDays,
        targetCompletion
      }
      tasks.value.push(newTask)
      return newTask
    }

    const toggleTask = (id: string) => {
      const task = tasks.value.find((t) => t.id === id)
      if (!task || getTaskPhase(task) === 'ENDED') return
      task.isEnabled = !task.isEnabled
    }

    const startIntervention = (interventionType: InterventionType | null, urgeId?: string) => {
      isInIntervention.value = true
      currentInterventionType.value = interventionType
      currentInterventionStartTime.value = Date.now()

      let urgeLog: UrgeLog

      if (urgeId) {
        // 如果传入了干预ID，查找并更新现有的记录
        const existingLog = urgeLogs.value.find((log) => log.id === urgeId)
        if (existingLog) {
          existingLog.assignedIntervention = interventionType
          existingLog.isCompleted = false
          existingLog.outcome = null
          urgeLog = existingLog
        } else {
          // 如果找不到，创建新的记录
          urgeLog = {
            id: Date.now().toString(),
            timestamp: Date.now(),
            assignedIntervention: interventionType,
            isCompleted: false,
            outcome: null
          }
          urgeLogs.value.unshift(urgeLog)
        }
      } else {
        // 如果没有传入干预ID，创建新的记录
        urgeLog = {
          id: Date.now().toString(),
          timestamp: Date.now(),
          assignedIntervention: interventionType,
          isCompleted: false,
          outcome: null
        }
        urgeLogs.value.unshift(urgeLog)
      }

      return urgeLog
    }

    const markInterventionCompleted = () => {
      if (urgeLogs.value.length > 0) {
        urgeLogs.value[0].isCompleted = true
      }
    }

    const setTriggerReason = (reason: string) => {
      if (urgeLogs.value.length > 0) {
        urgeLogs.value[0].triggerReason = reason
      }
    }

    const setCognitiveTag = (tag: string) => {
      if (urgeLogs.value.length > 0) {
        urgeLogs.value[0].cognitiveTag = tag
      }
    }

    const setEmotionTag = (tag: string) => {
      if (urgeLogs.value.length > 0) {
        urgeLogs.value[0].emotionTag = tag
      }
    }

    const setEmotionIntensity = (intensity: EmotionIntensity) => {
      if (urgeLogs.value.length > 0) {
        urgeLogs.value[0].emotionIntensity = intensity
      }
    }

    const completeIntervention = (outcome: Outcome, taskId?: string) => {
      if (urgeLogs.value.length > 0) {
        urgeLogs.value[0].outcome = outcome
        urgeLogs.value[0].taskId = taskId
      }

      currentInterventionType.value = null
      isInIntervention.value = false
      currentInterventionStartTime.value = null
    }

    const cancelIntervention = () => {
      currentInterventionType.value = null
      isInIntervention.value = false
      currentInterventionStartTime.value = null
    }

    const deleteTask = (id: string) => {
      // 删除任务
      tasks.value = tasks.value.filter((task) => task.id !== id)

      // 同时删除与该任务关联的冲动记录
      urgeLogs.value = urgeLogs.value.filter((log) => log.taskId !== id)

      // 同时删除与该任务关联的打卡记录
      checkInRecords.value = checkInRecords.value.filter((record) => record.taskId !== id)
    }

    const deleteUrgeLog = (id: string) => {
      urgeLogs.value = urgeLogs.value.filter((log) => log.id !== id)
    }

    const deleteCheckInRecord = (id: string) => {
      checkInRecords.value = checkInRecords.value.filter((record) => record.id !== id)
    }

    // 倾诉选项管理
    const addDumpOption = (text: string) => {
      const newOption: DumpOption = {
        id: Date.now().toString(),
        text
      }
      dumpOptions.value.push(newOption)
      return newOption
    }

    const editDumpOption = (id: string, text: string) => {
      const option = dumpOptions.value.find((o) => o.id === id)
      if (option) {
        option.text = text
      }
    }

    const deleteDumpOption = (id: string) => {
      dumpOptions.value = dumpOptions.value.filter((o) => o.id !== id)
    }

    const resetDumpOptions = () => {
      dumpOptions.value = [...DEFAULT_DUMP_OPTIONS]
    }

    // 记住最近五次倾诉输入（去重，最新在前）
    const rememberDumpInput = (text: string) => {
      const value = text.trim()
      if (!value) return
      recentDumpInputs.value = [value, ...recentDumpInputs.value.filter((t) => t !== value)].slice(
        0,
        5
      )
    }

    const addNian = (content: string, mood: NianMood = 'neutral', tags: string[] = []) => {
      const nian: Nian = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        timestamp: Date.now(),
        updatedAt: Date.now(),
        content,
        mood,
        tags
      }
      nians.value.unshift(nian)
      return nian
    }

    const updateNian = (id: string, updates: Partial<Pick<Nian, 'content' | 'mood' | 'tags'>>) => {
      const nian = nians.value.find((n) => n.id === id)
      if (!nian) return false
      Object.assign(nian, updates, { updatedAt: Date.now() })
      return true
    }

    const deleteNian = (id: string) => {
      nians.value = nians.value.filter((n) => n.id !== id)
    }

    const getNian = (id: string): Nian | undefined => {
      return nians.value.find((n) => n.id === id)
    }

    return {
      tasks,
      urgeLogs,
      checkInRecords,
      dumpOptions,
      recentDumpInputs,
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
      // 月视图相关
      currentMonthStart,
      monthViewData,
      currentMonthText,
      goToPreviousMonth,
      goToNextMonth,
      goToCurrentMonth,
      addTask,
      toggleTask,
      startIntervention,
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
      addDumpOption,
      editDumpOption,
      deleteDumpOption,
      resetDumpOptions,
      nians,
      sortedNians,
      recentNians,
      addNian,
      updateNian,
      deleteNian,
      getNian
    }
  },
  {
    persist: {
      key: 'self-discipline-app-store',
      paths: ['tasks', 'urgeLogs', 'checkInRecords', 'nians', 'dumpOptions', 'recentDumpInputs']
    }
  }
)
