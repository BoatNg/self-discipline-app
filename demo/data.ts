type Row = Record<string, unknown>

const now = new Date()

/** 相对今天的某一刻：at(-1, 9, 30) = 昨天 09:30 */
const at = (day: number, hour = 0, minute = 0) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, hour, minute).getTime()

const dateKey = (ts: number) => {
  const d = new Date(ts)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

const task = (id: string, name: string, type: string, start: number, end: number, on = true) => ({
  id,
  name,
  type,
  is_enabled: on,
  start_date: at(start),
  end_date: at(end),
  period_type: 'DAILY',
  custom_days: null,
  target_completion: null,
  created_at: at(start)
})

const tasks: Row[] = [
  // 进行中
  task('101', '睡前读书 20 分钟', 'DO_WANT', -45, 14), // 今天已打卡，长连续
  task('102', '晨跑', 'DO_WANT', -20, 9), // 今天未打卡，断断续续
  task('103', '每天写三行日记，记下一件值得感谢的小事和一件想改进的事', 'DO_WANT', 0, 20), // 超长名称，刚开始
  task('104', '不刷短视频', 'DONT_WANT', -30, 29), // 有抗住也有没扛住
  task('105', '不喝奶茶', 'DONT_WANT', -12, 17), // 从没失败
  // 未开始、已停用
  task('106', '学游泳', 'DO_WANT', 5, 34),
  task('107', '练字', 'DO_WANT', -10, 10, false),
  // 四种结束结果
  task('108', '早起 7 天', 'DO_WANT', -40, -34), // 已完成
  task('109', '冥想 21 天', 'DO_WANT', -60, -40), // 未完成
  task('110', '不熬夜', 'DONT_WANT', -50, -30), // 已守住
  task('111', '不乱买东西', 'DONT_WANT', -55, -26) // 有复发
]

const checkIns: Row[] = []
const checkIn = (taskId: string, day: number, hour: number) => {
  // 今天的打卡不能晚于现在
  const ts = day === 0 ? Math.min(at(0, hour), Date.now()) : at(day, hour, (day * -7) % 60)
  checkIns.push({
    id: `c${taskId}${-day}`,
    task_id: taskId,
    checked_at: ts,
    is_completed: true,
    date_key: dateKey(ts)
  })
}
for (let day = -45; day <= 0; day++) if (![-41, -33, -27, -19].includes(day)) checkIn('101', day, 22)
for (let day = -20; day < 0; day++) if (day % 4 !== 0) checkIn('102', day, 7)
for (let day = -40; day <= -34; day++) checkIn('108', day, 6)
for (let day = -60; day <= -48; day++) checkIn('109', day, 21)

let urgeId = 0
const urge = (ts: number, type: string | null, outcome: string | null, extra: Row = {}) => ({
  id: String(1000 + urgeId++),
  occurred_at: ts,
  assigned_intervention: type,
  is_completed: outcome !== null,
  outcome,
  trigger_reason: null,
  cognitive_tag: null,
  emotion_tag: null,
  emotion_intensity: null,
  task_id: '104',
  ...extra
})

/** 今天的冲动按「现在」往前推，保证不会出现在未来 */
const todayAt = (ratio: number) => at(0) + (Date.now() - at(0)) * ratio

const urges: Row[] = [
  urge(todayAt(0.35), 'BREATHE', 'resisted'),
  urge(todayAt(0.6), 'DUMP', 'relapsed', { cognitive_tag: '压力大 | 高强度工作后' }),
  urge(todayAt(0.68), 'EMOTION', 'resisted', { emotion_tag: '焦虑|无助' }),
  urge(todayAt(0.92), 'TIMER', 'resisted', { task_id: '105' }),
  urge(todayAt(0.97), null, null, { task_id: null }), // 中途退出
  urge(at(-1, 23, 10), 'TIMER', 'resisted'),
  urge(at(-1, 13, 5), 'DUMP', 'resisted', {
    task_id: null,
    cognitive_tag: '心里有点空，说不上来，就是很想随便点开点什么打发一下时间'
  }),
  urge(at(-3, 21), 'EMOTION', 'relapsed', { emotion_tag: '厌烦' }),
  urge(at(-6, 15), 'BREATHE', 'resisted', { task_id: '105' }),
  urge(at(-11, 22), 'TIMER', 'resisted'),
  urge(at(-18, 20), 'BREATHE', 'relapsed'),
  urge(at(-35, 22), 'TIMER', 'relapsed', { task_id: '111' }),
  urge(at(-38, 22), 'TIMER', 'resisted', { task_id: '110' })
]

const project = (id: string, title: string, outcome: string, extra: Row = {}) => ({
  id,
  title,
  outcome,
  next_action_id: null,
  stalled_since: null,
  created_at: at(-30),
  completed_at: null,
  archived: false,
  ...extra
})

const projects: Row[] = [
  project('p1', '装修书房', '书桌、灯、收纳全部到位', { next_action_id: 'w1' }),
  project('p2', '准备年终述职', '讲稿定稿，并完整演练过两遍', { next_action_id: 'a2' }),
  project('p3', '换工作', '拿到一份满意的新 offer', { stalled_since: at(-12) }),
  project('p4', '办护照', '拿到新护照', { stalled_since: at(-2) }),
  project('p5', '搬家', '旧房退租、新家住进去', { archived: true, completed_at: at(-9, 18) }),
  project('p6', '学日语', '不看字幕看完一集日剧', {
    archived: true,
    completed_at: at(-20, 21),
    ended_reason: 'dropped'
  })
]

const item = (id: string, content: string, status: string, extra: Row = {}) => ({
  id,
  content,
  status,
  project_id: null,
  scheduled_at: null,
  is_hard_time: false,
  waiting_for: null,
  follow_up_at: null,
  created_at: at(-5),
  completed_at: null,
  ...extra
})

const items: Row[] = [
  // 收件箱
  item('n1', '买猫粮', 'inbox', { created_at: at(-1, 9) }),
  item('n2', '约牙医复诊', 'inbox', { created_at: at(-1, 10) }),
  item('n3', '看看有没有适合周末带爸妈去、不用走太多路、停车也方便的地方', 'inbox', {
    created_at: at(-1, 11)
  }),
  // 今天：硬性时间、普通、委派到点
  item('a1', '和客户开会', 'actionable', { scheduled_at: at(0, 15, 30), is_hard_time: true }),
  item('a2', '写述职讲稿的开头', 'actionable', { scheduled_at: at(0, 20), project_id: 'p2' }),
  item('a3', '取快递', 'actionable', { scheduled_at: at(0, 19) }),
  item('w1', '确认装修报价', 'waiting', {
    waiting_for: '张师傅',
    follow_up_at: at(0, 0, 5),
    project_id: 'p1'
  }),
  // 逾期
  item('o1', '续签租房合同', 'actionable', { scheduled_at: at(-1, 10) }),
  item('o2', '把上个月的报销单整理好交给财务，并确认对方已经收到', 'actionable', {
    scheduled_at: at(-12, 10),
    is_hard_time: true
  }),
  // 以后
  item('f1', '体检', 'actionable', { scheduled_at: at(1, 8, 30), is_hard_time: true }),
  item('f2', '借小林的投影仪', 'waiting', { waiting_for: '小林', follow_up_at: at(1, 18) }),
  item('f3', '给车做保养', 'actionable', { scheduled_at: at(4, 10) }),
  item('f4', '续费域名', 'actionable', { scheduled_at: at(16, 9), is_hard_time: true }),
  // 以后再说
  item('s1', '学潜水', 'someday'),
  item('s2', '整理大学时的旧照片', 'someday', { created_at: at(-3) }),
  // 已完成，分布在这个月和上个月
  item('d1', '给妈妈打电话', 'done', { completed_at: todayAt(0.4) }),
  item('d2', '量书房尺寸', 'done', { completed_at: at(-3, 11), project_id: 'p1' }),
  item('d3', '选好书桌', 'done', { completed_at: at(-6, 20), project_id: 'p1' }),
  item('d4', '退旧房', 'done', { completed_at: at(-9, 17), project_id: 'p5' }),
  item('d5', '交物业费', 'done', { completed_at: at(-16, 12) })
]

export const buildDemoRows = (): Record<string, Row[]> => ({
  tasks,
  check_in_records: checkIns,
  urge_logs: urges,
  user_preferences: [{ recent_dump_inputs: ['压力大', '无聊', '高强度工作后'] }],
  projects,
  items
})
