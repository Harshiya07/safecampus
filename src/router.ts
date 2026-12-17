import { createRouter, createWebHashHistory } from 'vue-router'
import { useAdmin } from '@/stores/admin'

// Hash history: works on any static host and inside a native WebView (file:// URLs)
const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: () => import('@/views/student/StudentHome.vue'), meta: { title: 'SafeCampus' } },
    {
      path: '/admin/login',
      component: () => import('@/views/admin/AdminLogin.vue'),
      meta: { title: 'Control room sign-in' }
    },
    {
      path: '/admin',
      component: () => import('@/views/admin/AdminLayout.vue'),
      meta: { admin: true },
      children: [
        { path: '', component: () => import('@/views/admin/AdminLive.vue'), meta: { title: 'Live tracker' } },
        { path: 'new', component: () => import('@/views/admin/AdminCompose.vue'), meta: { title: 'New alert' } },
        { path: 'history', component: () => import('@/views/admin/AdminHistory.vue'), meta: { title: 'Alert history' } }
      ]
    },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
})

router.beforeEach((to) => {
  if (to.matched.some((r) => r.meta.admin) && !useAdmin().authed) {
    return { path: '/admin/login', query: { next: to.fullPath } }
  }
})
router.afterEach((to) => {
  document.title = to.meta.title === 'SafeCampus' ? 'SafeCampus' : `${to.meta.title ?? ''} · SafeCampus`
})

export default router
