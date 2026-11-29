<template>
  <div class="min-h-screen bg-slate-50">
    <!-- 상단 네비게이션 -->
    <header class="bg-white border-b border-gray-200 shadow-sm sticky top-0 z-10">
      <div class="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
            <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
          <span class="font-bold text-gray-900 text-lg">학생 관리 시스템</span>
        </div>
        <div class="flex items-center gap-3">
          <span class="text-sm text-gray-600">
            <span class="font-medium text-gray-900">{{ authStore.user?.name }}</span>
            <span class="ml-1.5 px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded-full text-xs font-medium">
              {{ authStore.user?.role === 'teacher' ? '교사' : '학부모' }}
            </span>
          </span>
          <NotificationBell />
          <button v-if="authStore.user?.role === 'master'" @click="router.push('/admin')"
            class="px-3 py-1.5 text-sm bg-red-50 hover:bg-red-100 text-red-700 font-medium rounded-lg transition">
            권한 관리
          </button>
          <template v-else>
            <button @click="router.push('/analytics')"
              class="px-3 py-1.5 text-sm bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-medium rounded-lg transition">
              분석 대시보드
            </button>
            <button @click="router.push('/counseling')"
              class="px-3 py-1.5 text-sm bg-violet-50 hover:bg-violet-100 text-violet-700 font-medium rounded-lg transition">
              상담 내역
            </button>
          </template>
          <button @click="logout"
            class="px-3 py-1.5 text-sm bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg transition">
            로그아웃
          </button>
        </div>
      </div>
    </header>

    <main class="max-w-6xl mx-auto px-6 py-8">
      <div class="mb-6">
        <h2 class="text-2xl font-bold text-gray-900">학생 목록</h2>
        <p class="text-sm text-gray-500 mt-1">총 {{ filteredStudents.length }}명</p>
      </div>

      <!-- 검색 -->
      <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4 mb-6 flex items-center gap-3">
        <svg class="w-4 h-4 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0" />
        </svg>
        <input type="text" v-model="searchQuery" placeholder="학생 이름으로 검색..."
          class="flex-1 text-sm outline-none text-gray-700 placeholder-gray-400" />
      </div>

      <!-- 테이블 -->
      <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <table class="w-full text-sm">
          <thead>
            <tr class="bg-gray-50 border-b border-gray-200">
              <th class="px-6 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">학년</th>
              <th class="px-6 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">반</th>
              <th class="px-6 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">번호</th>
              <th class="px-6 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">이름</th>
              <th class="px-6 py-3.5 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">관리</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="student in filteredStudents" :key="student._id" class="hover:bg-indigo-50 transition-colors">
              <td class="px-6 py-4 text-gray-700 font-medium">{{ student.grade_year }}학년</td>
              <td class="px-6 py-4 text-gray-700">{{ student.class_num }}반</td>
              <td class="px-6 py-4 text-gray-700">{{ student.student_num }}번</td>
              <td class="px-6 py-4">
                <div class="flex items-center gap-2.5">
                  <div class="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-semibold text-xs">
                    {{ student.name?.charAt(0) }}
                  </div>
                  <span class="font-medium text-gray-900">{{ student.name }}</span>
                </div>
              </td>
              <td class="px-6 py-4 text-right">
                <button @click="goToDetail(student._id)"
                  class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium rounded-lg transition">
                  상세보기
                </button>
              </td>
            </tr>
            <tr v-if="filteredStudents.length === 0">
              <td colspan="5" class="px-6 py-12 text-center text-gray-400 text-sm">조회된 학생이 없습니다.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </main>
    <AiChatbot />
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue';
import api from '../api/axios';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import NotificationBell from '../components/NotificationBell.vue';
import AiChatbot from '../components/AiChatbot.vue';

const students = ref([]);
const searchQuery = ref('');
const router = useRouter();
const authStore = useAuthStore();

onMounted(async () => {
  const res = await api.get('/api/students', {
    params: { role: authStore.user.role, user_id: authStore.user.user_id }
  });
  students.value = res.data;
});

const filteredStudents = computed(() =>
  students.value.filter(s => s.name.includes(searchQuery.value))
);

const goToDetail = (id) => router.push(`/student/${id}`);
const logout = async () => { await authStore.logout(); router.push('/login'); };
</script>
