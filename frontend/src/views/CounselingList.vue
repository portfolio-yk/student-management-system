<template>
  <div class="min-h-screen bg-slate-50">
    <header class="bg-white border-b border-gray-200 shadow-sm sticky top-0 z-10">
      <div class="max-w-6xl mx-auto px-6 py-4 flex items-center gap-4">
        <button @click="router.push('/')" class="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 transition">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
          메인으로
        </button>
        <div class="h-5 w-px bg-gray-300"></div>
        <h1 class="font-bold text-gray-900">전체 상담 내역</h1>
      </div>
    </header>

    <main class="max-w-6xl mx-auto px-6 py-8">
      <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-5 mb-6">
        <div class="flex flex-wrap gap-4 items-end">
          <div class="flex-1 min-w-48">
            <label class="block text-xs font-semibold text-gray-500 uppercase mb-1.5">학생 이름</label>
            <div class="relative">
              <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0" />
              </svg>
              <input type="text" v-model="searchName" placeholder="이름 입력..."
                class="w-full pl-9 pr-4 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent" />
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-500 uppercase mb-1.5">기간</label>
            <div class="flex items-center gap-2">
              <input type="date" v-model="startDate" class="px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              <span class="text-gray-400 text-sm">~</span>
              <input type="date" v-model="endDate" class="px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
          </div>
        </div>
      </div>

      <p class="text-sm text-gray-500 mb-4">총 <span class="font-semibold text-gray-900">{{ filteredCounselings.length }}</span>건</p>

      <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <table class="w-full text-sm">
          <thead>
            <tr class="bg-gray-50 border-b border-gray-200">
              <th class="px-6 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase">상담 일자</th>
              <th class="px-6 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase">학생</th>
              <th class="px-6 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase">주요 내용</th>
              <th class="px-6 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase">다음 계획</th>
              <th class="px-6 py-3.5 text-center text-xs font-semibold text-gray-500 uppercase">학부모 공개</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="item in filteredCounselings" :key="item._id" class="hover:bg-slate-50 transition-colors">
              <td class="px-6 py-4 whitespace-nowrap text-gray-600">{{ new Date(item.counseling_date).toLocaleDateString('ko-KR') }}</td>
              <td class="px-6 py-4 font-medium text-gray-900">{{ item.student_name }}</td>
              <td class="px-6 py-4 max-w-xs truncate text-gray-600">{{ item.main_content }}</td>
              <td class="px-6 py-4 max-w-xs truncate text-gray-500">{{ item.next_plan }}</td>
              <td class="px-6 py-4 text-center">
                <span :class="item.shared_with_parent ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'"
                  class="px-2.5 py-1 rounded-full text-xs font-medium">
                  {{ item.shared_with_parent ? '공개' : '비공개' }}
                </span>
              </td>
            </tr>
            <tr v-if="filteredCounselings.length === 0">
              <td colspan="5" class="px-6 py-16 text-center text-gray-400 text-sm">조건에 맞는 상담 내역이 없습니다.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </main>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import api from '../api/axios';

const router = useRouter();
const searchName = ref('');
const startDate = ref('');
const endDate = ref('');
const counselings = ref([]);

onMounted(async () => {
  const { data } = await api.get('/api/counselings');
  counselings.value = data;
});

const filteredCounselings = computed(() => {
  return counselings.value.filter(item => {
    const matchName = item.student_name.includes(searchName.value);
    const itemDate = item.counseling_date.substring(0, 10);
    let matchDate = true;
    if (startDate.value && endDate.value) matchDate = itemDate >= startDate.value && itemDate <= endDate.value;
    else if (startDate.value) matchDate = itemDate >= startDate.value;
    else if (endDate.value) matchDate = itemDate <= endDate.value;
    return matchName && matchDate;
  });
});
</script>
