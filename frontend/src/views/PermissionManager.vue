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
            class="px-4 py-1.5 rounded-lg text-sm font-medium transition text-gray-500 hover:text-gray-900 hover:bg-white">
            회원 승인
          </button>
          <button @click="router.push('/admin')"
            class="px-4 py-1.5 rounded-lg text-sm font-medium transition bg-indigo-600 text-white shadow-sm">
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
      <div class="mb-6 flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">역할별 권한 설정</h2>
          <p class="text-sm text-gray-500 mt-1">각 역할이 컬렉션에 접근할 수 있는 권한을 설정합니다.</p>
        </div>
        <div v-if="saveStatus" :class="saveStatus === 'success' ? 'text-emerald-600 bg-emerald-50' : 'text-red-600 bg-red-50'"
          class="px-4 py-2 rounded-lg text-sm font-medium">
          {{ saveStatus === 'success' ? '✓ 저장되었습니다' : '✗ 저장 실패' }}
        </div>
      </div>

      <!-- 로딩 -->
      <div v-if="loading" class="flex justify-center py-20">
        <div class="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
      </div>

      <!-- 탭 -->
      <div v-else>
        <div class="flex gap-1 bg-white border border-gray-200 rounded-xl p-1 shadow-sm mb-6 w-fit">
          <button v-for="r in roles" :key="r.key"
            @click="activeRole = r.key"
            :class="activeRole === r.key ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'"
            class="px-5 py-2 rounded-lg text-sm font-medium transition">
            {{ r.label }}
          </button>
        </div>

        <!-- 권한 테이블 -->
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <table class="w-full text-sm">
            <thead>
              <tr class="bg-gray-50 border-b border-gray-200">
                <th class="px-6 py-3.5 text-left text-xs font-semibold text-gray-500 uppercase w-48">컬렉션</th>
                <th class="px-6 py-3.5 text-center text-xs font-semibold text-gray-500 uppercase">생성</th>
                <th class="px-6 py-3.5 text-center text-xs font-semibold text-gray-500 uppercase">조회</th>
                <th class="px-6 py-3.5 text-center text-xs font-semibold text-gray-500 uppercase">수정</th>
                <th class="px-6 py-3.5 text-center text-xs font-semibold text-gray-500 uppercase">삭제</th>
                <th class="px-6 py-3.5 text-center text-xs font-semibold text-gray-500 uppercase w-24">저장</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="col in collections" :key="col.key" class="hover:bg-slate-50">
                <td class="px-6 py-4 font-medium text-gray-800">
                  <span class="px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-mono">{{ col.key }}</span>
                  <span class="ml-2 text-gray-600 text-xs">{{ col.label }}</span>
                </td>
                <td class="px-6 py-4 text-center" v-for="op in operations" :key="op">
                  <input type="checkbox"
                    :checked="getPermission(activeRole, col.key, op)"
                    @change="setPermission(activeRole, col.key, op, $event.target.checked)"
                    class="w-4 h-4 accent-indigo-600 cursor-pointer" />
                </td>
                <td class="px-6 py-4 text-center">
                  <button @click="save(activeRole, col.key)"
                    :disabled="!isDirty(activeRole, col.key)"
                    :class="isDirty(activeRole, col.key)
                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                      : 'bg-gray-100 text-gray-400 cursor-not-allowed'"
                    class="px-3 py-1.5 text-xs font-medium rounded-lg transition">
                    저장
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- 전체 저장 -->
        <div class="mt-4 flex justify-end">
          <button @click="saveAll"
            :disabled="!hasAnyDirty"
            :class="hasAnyDirty ? 'bg-indigo-600 hover:bg-indigo-700 text-white' : 'bg-gray-100 text-gray-400 cursor-not-allowed'"
            class="px-6 py-2.5 text-sm font-medium rounded-lg transition">
            전체 저장
          </button>
        </div>
      </div>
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

const loading = ref(true);
const saveStatus = ref(null);
const activeRole = ref('teacher');

const roles = [
  { key: 'teacher', label: '교사' },
  { key: 'parent', label: '학부모' },
  { key: 'student', label: '학생' },
];

const collections = [
  { key: 'students',      label: '학생' },
  { key: 'grades',        label: '성적' },
  { key: 'counselings',   label: '상담' },
  { key: 'behaviors',     label: '행동특성' },
  { key: 'attitudes',     label: '수업태도' },
  { key: 'attendances',   label: '출결' },
  { key: 'special_notes', label: '특기사항' },
];

const operations = ['create', 'read', 'update', 'delete'];

// { 'teacher:grades': { create: true, read: true, ... } }
const original = ref({});
const current = ref({});

function key(role, col) { return `${role}:${col}`; }

function getPermission(role, col, op) {
  return current.value[key(role, col)]?.[op] ?? false;
}

function setPermission(role, col, op, value) {
  const k = key(role, col);
  if (!current.value[k]) current.value[k] = { create: false, read: false, update: false, delete: false };
  current.value[k] = { ...current.value[k], [op]: value };
}

function isDirty(role, col) {
  const k = key(role, col);
  const orig = original.value[k];
  const curr = current.value[k];
  if (!orig || !curr) return false;
  return operations.some(op => orig[op] !== curr[op]);
}

const hasAnyDirty = computed(() =>
  roles.some(r => collections.some(c => isDirty(r.key, c.key)))
);

async function save(role, col) {
  try {
    const k = key(role, col);
    await api.put(`/api/admin/access-controls/${role}/${col}`, { permissions: current.value[k] });
    original.value[k] = { ...current.value[k] };
    showStatus('success');
  } catch {
    showStatus('error');
  }
}

async function saveAll() {
  try {
    const tasks = [];
    for (const r of roles) {
      for (const c of collections) {
        if (isDirty(r.key, c.key)) tasks.push(save(r.key, c.key));
      }
    }
    await Promise.all(tasks);
    showStatus('success');
  } catch {
    showStatus('error');
  }
}

function showStatus(type) {
  saveStatus.value = type;
  setTimeout(() => { saveStatus.value = null; }, 2500);
}

onMounted(async () => {
  try {
    const { data } = await api.get('/api/admin/access-controls');
    data.forEach(item => {
      const k = key(item.role, item.collection_name);
      original.value[k] = { ...item.permissions };
      current.value[k] = { ...item.permissions };
    });
  } finally {
    loading.value = false;
  }
});

const logout = async () => {
  await authStore.logout();
  router.push('/login');
};
</script>
