import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth' // Pinia 로그인 스토어
import LoginView from '../views/LoginView.vue'
import MainDashboard from '../views/MainDashboard.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: LoginView
    },
    {
      path: '/',
      name: 'main',
      component: MainDashboard,
      meta: { requiresAuth: true } // 로그인이 필요한 페이지 표시
    },
    {
      path: '/student/:id', // :id 부분에 학생 ID가 들어갑니다
      name: 'studentDetail',
      component: () => import('../views/StudentDetail.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/counseling',
      name: 'counselingList',
      component: () => import('../views/CounselingList.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/admin',
      name: 'admin',
      component: () => import('../views/PermissionManager.vue'),
      meta: { requiresAuth: true, requiresMaster: true }
    },
    {
      path: '/analytics',
      name: 'analytics',
      component: () => import('../views/AnalyticsDashboard.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/admin/approvals',
      name: 'adminApprovals',
      component: () => import('../views/UserApprovalView.vue'),
      meta: { requiresAuth: true, requiresMaster: true }
    },
    {
      path: '/social-callback',
      name: 'socialCallback',
      component: () => import('../views/SocialCallback.vue'),
    }
  ]
})

// 네비게이션 가드: 로그인 안 한 사용자가 메인 페이지로 가려고 하면 로그인 창으로 튕겨냄
router.beforeEach((to, from, next) => {
  const authStore = useAuthStore()

  if (to.meta.requiresAuth && !authStore.user) {
    return next('/login')
  }
  if (to.meta.requiresMaster && authStore.user?.role !== 'master') {
    return next('/')
  }
  // master는 /admin/* 외 페이지 접근 시 /admin/approvals로 리디렉션
  if (authStore.user?.role === 'master' && !to.path.startsWith('/admin') && to.path !== '/login') {
    return next('/admin/approvals')
  }
  next()
})

export default router