import { createRouter, createWebHashHistory } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'

/**
 * 用 hash 路由（URL 形如 /?sharecode=xxx#/settings）。
 *
 * 原因：发布用的静态托管没有 SPA 回退——history 模式下整页访问 /settings
 * 会被服务端直接 404；而托管方还要求 URL 上带 sharecode，path 一旦变化
 * 更容易触发「链接不完整」拦页。hash 路由让所有页面都停在 "/"，
 * 刷新、深链接、微信内打开都不会再落到不存在的路径上。
 */
const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
      meta: { title: '一念' }
    },
    {
      path: '/intervention',
      name: 'intervention',
      component: () => import('@/views/InterventionView.vue'),
      meta: { title: '冲动干预', requiresIntervention: true }
    },
    {
      path: '/result',
      name: 'result',
      component: () => import('@/views/ResultView.vue'),
      meta: { title: '结果记录', requiresIntervention: true }
    },
    {
      path: '/history',
      name: 'history-overview',
      component: () => import('@/views/HistoryOverviewView.vue'),
      meta: { title: '记录' }
    },
    {
      path: '/history/detail',
      name: 'history-detail',
      component: () => import('@/views/HistoryDetailView.vue'),
      meta: { title: '历史记录' }
    },
    {
      path: '/settings',
      name: 'settings',
      component: () => import('@/views/SettingsView.vue'),
      meta: { title: '设置' }
    },
    {
      path: '/checkin/:taskId',
      name: 'checkin',
      component: () => import('@/views/CheckInView.vue'),
      meta: { title: '每日打卡' }
    },
    {
      path: '/task/create',
      name: 'task-create',
      component: () => import('@/views/TaskCreateView.vue'),
      meta: { title: '创建任务' }
    },
    {
      path: '/nian',
      name: 'nian',
      component: () => import('@/views/NianListView.vue'),
      meta: { title: '念' }
    },
    {
      path: '/nian/:id',
      name: 'nian-detail',
      component: () => import('@/views/NianDetailView.vue'),
      meta: { title: '写一念' }
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/'
    }
  ],
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    return { top: 0 }
  }
})

router.beforeEach((to, _, next) => {
  document.title = to.meta.title ? `${to.meta.title} - 一念` : '一念'

  if (to.meta.requiresIntervention) {
    const store = useUrgeStore()

    // 允许访问/intervention来初始化状态，但阻止直接访问/result
    if (to.name === 'result' && !store.isInIntervention) {
      console.log('阻止直接访问结果页面')
      next('/')
      return
    }

    // /intervention 页面会在mounted中设置isInIntervention为true
  }

  next()
})

export default router
