<template>
  <div class="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-blue-50 flex items-center justify-center">
    <div class="bg-white rounded-2xl shadow-xl border border-gray-100 p-8 w-full max-w-sm text-center">
      <template v-if="status === 'loading'">
        <div class="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p class="text-gray-600 text-sm">로그인 처리 중...</p>
      </template>
      <template v-else-if="status === 'pending'">
        <div class="w-12 h-12 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg class="w-6 h-6 text-yellow-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h2 class="text-lg font-semibold text-gray-800 mb-2">승인 대기 중</h2>
        <p class="text-sm text-gray-500 mb-6">관리자 승인 후 로그인할 수 있습니다.</p>
        <button @click="$router.push('/login')" class="w-full py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-semibold">
          로그인으로 돌아가기
        </button>
      </template>
      <template v-else-if="status === 'error'">
        <div class="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg class="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </div>
        <h2 class="text-lg font-semibold text-gray-800 mb-2">로그인 실패</h2>
        <p class="text-sm text-gray-500 mb-6">소셜 로그인 중 오류가 발생했습니다.</p>
        <button @click="$router.push('/login')" class="w-full py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-semibold">
          다시 시도하기
        </button>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';

const router = useRouter();
const authStore = useAuthStore();
const status = ref('loading');

onMounted(() => {
  const params = new URLSearchParams(window.location.search);
  const error = params.get('error');

  if (error === 'pending') {
    status.value = 'pending';
    return;
  }
  if (error) {
    status.value = 'error';
    return;
  }

  const accessToken  = params.get('accessToken');
  const refreshToken = params.get('refreshToken');
  const user_id      = params.get('user_id');
  const role         = params.get('role');
  const name         = params.get('name');

  if (!accessToken) {
    status.value = 'error';
    return;
  }

  authStore.login({ accessToken, refreshToken, user_id, role, name, success: true });
  router.replace('/');
});
</script>
