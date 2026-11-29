<template>
  <div class="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-blue-50 flex items-center justify-center p-4">
    <div class="w-full max-w-md">
      <!-- 로고 영역 -->
      <div class="text-center mb-8">
        <div class="inline-flex items-center justify-center w-16 h-16 bg-indigo-600 rounded-2xl shadow-lg mb-4">
          <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
              d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
          </svg>
        </div>
        <h1 class="text-2xl font-bold text-gray-900">학생 관리 시스템</h1>
        <p class="text-sm text-gray-500 mt-1">Student Management System</p>
      </div>

      <!-- 카드 -->
      <div class="bg-white rounded-2xl shadow-xl border border-gray-100 p-8">
        <h2 class="text-lg font-semibold text-gray-800 mb-6">로그인</h2>

        <form @submit.prevent="handleLogin" class="space-y-5">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1.5">아이디</label>
            <input
              type="text"
              v-model="login_id"
              placeholder="아이디를 입력하세요"
              required
              class="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent focus:bg-white transition"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1.5">비밀번호</label>
            <input
              type="password"
              v-model="password"
              placeholder="비밀번호를 입력하세요"
              required
              class="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent focus:bg-white transition"
            />
          </div>

          <div v-if="errorMsg" class="flex items-center gap-2 p-3 bg-red-50 border border-red-100 rounded-xl text-sm text-red-600">
            <svg class="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/>
            </svg>
            {{ errorMsg }}
          </div>

          <button
            type="submit"
            :disabled="loading"
            class="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold rounded-xl text-sm transition shadow-sm"
          >
            {{ loading ? '로그인 중...' : '로그인' }}
          </button>
        </form>

        <!-- 구분선 -->
        <div class="flex items-center gap-3 my-6">
          <div class="flex-1 h-px bg-gray-200"></div>
          <span class="text-xs text-gray-400 font-medium">또는</span>
          <div class="flex-1 h-px bg-gray-200"></div>
        </div>

        <!-- 소셜 로그인 -->
        <div class="space-y-3">
          <!-- 카카오 -->
          <button
            type="button"
            class="w-full flex items-center justify-center gap-2.5 py-3 rounded-xl text-sm font-semibold transition"
            style="background-color: #FEE500; color: #191919;"
            @click="loginWithKakao"
          >
            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 3C6.477 3 2 6.477 2 10.8c0 2.7 1.6 5.08 4.03 6.53L5 21l4.6-2.4c.78.14 1.58.2 2.4.2 5.523 0 10-3.477 10-7.8S17.523 3 12 3z"/>
            </svg>
            카카오로 로그인
          </button>

          <!-- 네이버 -->
          <button
            type="button"
            class="w-full flex items-center justify-center gap-2.5 py-3 rounded-xl text-sm font-semibold text-white transition"
            style="background-color: #03C75A;"
            @click="loginWithNaver"
          >
            <span class="text-base font-black leading-none">N</span>
            네이버로 로그인
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import axios from 'axios';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';

const login_id = ref('');
const password = ref('');
const errorMsg = ref('');
const loading = ref(false);
const router = useRouter();
const authStore = useAuthStore();

const loginWithKakao = () => { window.location.href = 'http://localhost:3000/api/auth/kakao'; };
const loginWithNaver = () => { window.location.href = 'http://localhost:3000/api/auth/naver'; };

const handleLogin = async () => {
  errorMsg.value = '';
  loading.value = true;
  try {
    const res = await axios.post('http://localhost:3000/api/login', {
      login_id: login_id.value,
      password: password.value
    });
    if (res.data.success) {
      authStore.login(res.data);
      router.push('/');
    }
  } catch (error) {
    errorMsg.value = error.response?.data?.message || '로그인 중 오류가 발생했습니다.';
  } finally {
    loading.value = false;
  }
};
</script>
