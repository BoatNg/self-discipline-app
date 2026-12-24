import { createRouter, createWebHashHistory } from 'vue-router'
import { useUrgeStore } from '@/stores/useUrgeStore'
import { useItemStore } from '@/stores/useItemStore'
import { useCloudStore } from '@/stores/useCloudStore'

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
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { title: '登录', public: true }
    },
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
      meta: { title: '先停一停', requiresIntervention: true }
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
      path: '/items',
      name: 'items',
      component: () => import('@/views/items/ItemsView.vue'),
      meta: { title: '事项' }
    },
    {
      path: '/items/inbox',
      name: 'items-inbox',
      component: () => import('@/views/items/InboxView.vue'),
      meta: { title: '收件箱' }
    },
    {
      // 老链接（含「变成项目」的返回）仍可用，统一落到事项页的标签
      path: '/items/someday',
      redirect: { path: '/items', query: { view: 'someday' } }
    },
    {
      path: '/items/project/create',
      name: 'items-project-create',
      component: () => import('@/views/items/ProjectCreateView.vue'),
      meta: { title: '新建项目' }
    },
    {
      path: '/items/project/:id',
      name: 'items-project-detail',
      component: () => import('@/views/items/ProjectDetailView.vue'),
      meta: { title: '项目' }
    },
    {
      path: '/history/detail',
      name: 'history-detail',
      component: () => import('@/views/HistoryDetailView.vue'),
      meta: { title: '全部记录' }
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
      meta: { title: '打卡' }
    },
    {
      path: '/task/create',
      name: 'task-create',
      component: () => import('@/views/TaskCreateView.vue'),
      meta: { title: '创建任务' }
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

router.beforeEach(async (to) => {
  const title = to.meta.title as string | undefined
  document.title = title && title !== '一念' ? `${title} - 一念` : '一念'

  const cloudStore = useCloudStore()
  if (!cloudStore.initialized) {
    try {
      await cloudStore.init()
    } catch (err) {
      console.warn('[登录态] 初始化失败:', (err as Error).message)
    }
  }

  if (to.name === 'login') {
    return cloudStore.isSignedIn ? '/' : true
  }

  if (!cloudStore.isSignedIn) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }

  // 已登录但云端数据尚未加载完成（首次进入 / 刷新）时先拉取
  const store = useUrgeStore()
  const itemStore = useItemStore()
  if (!store.loaded || !itemStore.loaded) {
    try {
      await cloudStore.ensureDataLoaded()
    } catch (err) {
      console.warn('[云端] 加载用户数据失败:', (err as Error).message)
    }
  }

  if (to.meta.requiresIntervention) {
    // 允许访问 /intervention 来初始化状态，但阻止直接访问 /result
    if (to.name === 'result' && !store.isInIntervention) {
      return '/'
    }
  }

  return true
})

export default router
