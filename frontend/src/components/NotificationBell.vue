<template>
  <div class="relative" ref="bellRef">
    <button @click="toggle"
      class="relative p-2 text-gray-500 hover:text-gray-800 transition rounded-lg hover:bg-gray-100">
      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
          d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
      </svg>
      <span v-if="unreadCount > 0"
        class="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center font-bold leading-none">
        {{ unreadCount > 9 ? '9+' : unreadCount }}
      </span>
    </button>

    <div v-if="open"
      class="absolute right-0 top-full mt-2 w-80 bg-white rounded-xl border border-gray-200 shadow-xl z-50">
      <div class="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <span class="font-semibold text-gray-800 text-sm">알림</span>
        <button v-if="unreadCount > 0" @click="readAll"
          class="text-xs text-indigo-600 hover:text-indigo-800 transition">모두 읽음</button>
      </div>
      <div class="max-h-72 overflow-y-auto divide-y divide-gray-50">
        <p v-if="notifications.length === 0" class="px-4 py-8 text-center text-gray-400 text-sm">
          알림이 없습니다.
        </p>
        <div v-for="n in notifications" :key="n._id"
          :class="n.is_read ? 'bg-white' : 'bg-indigo-50'"
          class="px-4 py-3">
          <div class="flex items-start gap-2">
            <span class="mt-0.5 w-2 h-2 rounded-full shrink-0"
              :class="n.is_read ? 'bg-gray-300' : 'bg-indigo-500'"></span>
            <div>
              <p class="text-sm text-gray-800 leading-snug">{{ n.message }}</p>
              <p class="text-xs text-gray-400 mt-1">{{ formatDate(n.created_at) }}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import api from '../api/axios';

const open = ref(false);
const notifications = ref([]);
const bellRef = ref(null);

const unreadCount = computed(() => notifications.value.filter(n => !n.is_read).length);

function formatDate(d) {
  if (!d) return '';
  const date = new Date(d);
  const now = new Date();
  const diff = Math.floor((now - date) / 1000);
  if (diff < 60) return '방금 전';
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`;
  return date.toLocaleDateString('ko-KR');
}

async function fetchNotifications() {
  try {
    const { data } = await api.get('/api/notifications');
    notifications.value = data;
  } catch {}
}

async function readAll() {
  await api.put('/api/notifications/read-all');
  notifications.value = notifications.value.map(n => ({ ...n, is_read: true }));
}

function toggle() { open.value = !open.value; }

function handleClickOutside(e) {
  if (bellRef.value && !bellRef.value.contains(e.target)) open.value = false;
}

let pollTimer = null;
onMounted(() => {
  fetchNotifications();
  pollTimer = setInterval(fetchNotifications, 30000);
  document.addEventListener('click', handleClickOutside);
});

onUnmounted(() => {
  clearInterval(pollTimer);
  document.removeEventListener('click', handleClickOutside);
});
</script>
