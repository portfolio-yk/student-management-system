<template>
  <div class="min-h-screen bg-slate-50">
    <!-- 헤더 -->
    <header class="bg-white border-b border-gray-200 shadow-sm sticky top-0 z-10">
      <div class="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
            <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
          <span class="font-bold text-gray-900 text-lg">관리자</span>
        </div>

        <!-- 관리자 탭 -->
        <div class="flex gap-1 bg-gray-100 rounded-xl p-1">
          <button @click="router.push('/admin/approvals')"
            class="px-4 py-1.5 rounded-lg text-sm font-medium transition bg-indigo-600 text-white shadow-sm">
            회원 승인
          </button>
          <button @click="router.push('/admin')"
            class="px-4 py-1.5 rounded-lg text-sm font-medium transition text-gray-500 hover:text-gray-900 hover:bg-white">
            권한 관리
          </button>
        </div>

        <div class="flex items-center gap-3">
          <span class="text-sm font-medium text-gray-900">{{ authStore.user?.name }}
            <span class="ml-1.5 px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs font-medium">관리자</span>
          </span>
          <button @click="logout" class="px-3 py-1.5 text-sm bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg transition">
            로그아웃
          </button>
        </div>
      </div>
    </header>

    <main class="max-w-6xl mx-auto px-6 py-8">
      <!-- 타이틀 -->
      <div class="mb-6 flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">회원 승인 관리</h2>
          <p class="text-sm text-gray-500 mt-1">소셜 로그인으로 가입 신청한 사용자를 승인하거나 거절합니다.</p>
        </div>
        <button @click="loadUsers" class="flex items-center gap-1.5 px-3 py-2 text-sm text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
          </svg>
          새로고침
        </button>
      </div>

      <!-- 상태 필터 탭 -->
      <div class="flex gap-1 bg-white border border-gray-200 rounded-xl p-1 shadow-sm mb-6 w-fit">
        <button v-for="tab in tabs" :key="tab.key"
          @click="activeTab = tab.key; loadUsers()"
          :class="activeTab === tab.key ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'"
          class="px-5 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2">
          {{ tab.label }}
          <span v-if="tab.key === 'pending' && pendingCount > 0"
            class="inline-flex items-center justify-center w-5 h-5 text-xs font-bold rounded-full"
            :class="activeTab === 'pending' ? 'bg-white/30 text-white' : 'bg-red-100 text-red-600'">
            {{ pendingCount }}
          </span>
        </button>
      </div>

      <!-- 로딩 -->
      <div v-if="loading" class="flex justify-center py-20">
        <div class="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
      </div>

      <!-- 빈 상태 -->
      <div v-else-if="users.length === 0" class="bg-white rounded-xl border border-gray-200 shadow-sm py-16 text-center">
        <div class="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
          <svg class="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/>
          </svg>
        </div>
        <p class="text-gray-500 text-sm">해당 상태의 사용자가 없습니다.</p>
      </div>

      <!-- 사용자 테이블 -->
      <div v-else class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <table class="w-full text-sm">
          <thead>
            <tr class="bg-gray-50 border-b border-gray-200">
              <th class="px-6 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">이름</th>
              <th class="px-6 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">소셜</th>
              <th class="px-6 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">전화번호</th>
              <th class="px-6 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">신청일시</th>
              <th class="px-6 py-3.5 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">상태</th>
              <th v-if="activeTab === 'pending'" class="px-6 py-3.5 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">처리</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="user in users" :key="user._id" class="hover:bg-slate-50 transition-colors">
              <!-- 이름 -->
              <td class="px-6 py-4">
                <div class="flex items-center gap-2.5">
                  <div class="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                    :style="{ backgroundColor: providerColor(user.provider) }">
                    {{ user.name?.charAt(0) }}
                  </div>
                  <span class="font-medium text-gray-900">{{ user.name }}</span>
                </div>
              </td>

              <!-- 소셜 제공자 -->
              <td class="px-6 py-4">
                <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold"
                  :class="user.provider === 'kakao'
                    ? 'bg-yellow-100 text-yellow-800'
                    : 'bg-green-100 text-green-800'">
                  <span class="font-black">{{ user.provider === 'kakao' ? 'K' : 'N' }}</span>
                  {{ user.provider === 'kakao' ? '카카오' : '네이버' }}
                </span>
              </td>

              <!-- 전화번호 -->
              <td class="px-6 py-4 text-gray-600">{{ user.phone ?? '-' }}</td>

              <!-- 신청일시 -->
              <td class="px-6 py-4 text-gray-500">{{ formatDate(user.applied_at) }}</td>

              <!-- 상태 -->
              <td class="px-6 py-4 text-center">
                <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold"
                  :class="{
                    'bg-amber-100 text-amber-700': user.status === 'pending',
                    'bg-emerald-100 text-emerald-700': user.status === 'approved',
                    'bg-red-100 text-red-600': user.status === 'rejected',
                  }">
                  <span class="w-1.5 h-1.5 rounded-full"
                    :class="{
                      'bg-amber-500': user.status === 'pending',
                      'bg-emerald-500': user.status === 'approved',
                      'bg-red-500': user.status === 'rejected',
                    }"></span>
                  {{ statusLabel(user.status) }}
                </span>
              </td>

              <!-- 승인/거절 버튼 (대기 탭에서만) -->
              <td v-if="activeTab === 'pending'" class="px-6 py-4">
                <div class="flex items-center justify-center gap-2">
                  <button @click="approve(user)"
                    :disabled="processing === user._id"
                    class="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white rounded-lg transition">
                    승인
                  </button>
                  <button @click="reject(user)"
                    :disabled="processing === user._id"
                    class="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-red-50 disabled:opacity-50 text-red-600 border border-red-200 rounded-lg transition">
                    거절
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- 토스트 -->
      <Transition name="toast">
        <div v-if="toast"
          class="fixed bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 px-5 py-3 rounded-xl shadow-lg text-sm font-medium text-white"
          :class="toast.type === 'success' ? 'bg-emerald-600' : 'bg-red-600'">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path v-if="toast.type === 'success'" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/>
            <path v-else stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12"/>
          </svg>
          {{ toast.message }}
        </div>
      </Transition>
    </main>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import api from '../api/axios';

const router = useRouter();
const authStore = useAuthStore();

const users = ref([]);
const loading = ref(true);
const processing = ref(null);
const activeTab = ref('pending');
const toast = ref(null);

const tabs = [
  { key: 'pending',  label: '대기' },
  { key: 'approved', label: '승인' },
  { key: 'rejected', label: '거절' },
  { key: 'all',      label: '전체' },
];

const pendingCount = computed(() =>
  users.value.filter(u => u.status === 'pending').length
);

async function loadUsers() {
  loading.value = true;
  try {
    const { data } = await api.get(`/api/admin/pending-users?status=${activeTab.value}`);
    users.value = data;
  } finally {
    loading.value = false;
  }
}

async function approve(user) {
  processing.value = user._id;
  try {
    await api.put(`/api/admin/users/${user._id}/approve`);
    showToast('success', `${user.name} 승인 완료`);
    await loadUsers();
  } catch {
    showToast('error', '처리 중 오류가 발생했습니다.');
  } finally {
    processing.value = null;
  }
}

async function reject(user) {
  processing.value = user._id;
  try {
    await api.put(`/api/admin/users/${user._id}/reject`);
    showToast('error', `${user.name} 거절 완료`);
    await loadUsers();
  } catch {
    showToast('error', '처리 중 오류가 발생했습니다.');
  } finally {
    processing.value = null;
  }
}

function showToast(type, message) {
  toast.value = { type, message };
  setTimeout(() => { toast.value = null; }, 2500);
}

function statusLabel(status) {
  return { pending: '대기 중', approved: '승인됨', rejected: '거절됨' }[status] ?? status;
}

function providerColor(provider) {
  return provider === 'kakao' ? '#a16207' : '#15803d';
}

function formatDate(date) {
  if (!date) return '-';
  return new Date(date).toLocaleString('ko-KR', {
    month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
}

onMounted(loadUsers);

const logout = async () => {
  await authStore.logout();
  router.push('/login');
};
</script>

<style scoped>
.toast-enter-active { transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1); }
.toast-leave-active { transition: all 0.2s ease-in; }
.toast-enter-from  { opacity: 0; transform: translateX(-50%) translateY(16px); }
.toast-leave-to    { opacity: 0; transform: translateX(-50%) translateY(8px); }
</style>
