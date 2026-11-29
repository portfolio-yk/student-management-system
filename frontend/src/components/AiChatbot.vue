<template>
  <div class="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3">

    <!-- 챗봇 창 -->
    <Transition name="chat-slide">
      <div v-if="open"
        class="w-96 h-[620px] bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-gray-100"
        style="box-shadow: 0 25px 60px -10px rgba(99,102,241,0.25), 0 10px 30px -10px rgba(0,0,0,0.12);">

        <!-- 헤더 -->
        <div class="relative flex items-center gap-3 px-5 py-4 bg-gradient-to-r from-violet-600 to-indigo-600 text-white overflow-hidden shrink-0">
          <!-- 배경 장식 원 -->
          <div class="absolute -top-5 -right-5 w-28 h-28 bg-white/10 rounded-full pointer-events-none"></div>
          <div class="absolute -bottom-8 -left-4 w-24 h-24 bg-white/5 rounded-full pointer-events-none"></div>

          <!-- AI 아이콘 -->
          <div class="relative z-10 w-10 h-10 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center shrink-0">
            <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2a2 2 0 012 2c0 .74-.4 1.39-1 1.73V7h1a7 7 0 017 7h1a1 1 0 010 2h-1v1a2 2 0 01-2 2H5a2 2 0 01-2-2v-1H2a1 1 0 010-2h1a7 7 0 017-7h1V5.73c-.6-.34-1-.99-1-1.73a2 2 0 012-2z"/>
            </svg>
          </div>

          <!-- 타이틀 + 상태 -->
          <div class="relative z-10 min-w-0">
            <p class="font-bold text-sm tracking-wide">AI 학습 도우미</p>
            <div class="flex items-center gap-1.5 mt-0.5">
              <span class="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse shrink-0"></span>
              <p class="text-xs text-white/75 truncate">온라인 · 학생 데이터 연동 중</p>
            </div>
          </div>

          <!-- 닫기 버튼 -->
          <button @click="open = false"
            class="relative z-10 ml-auto w-8 h-8 bg-white/10 hover:bg-white/25 rounded-xl flex items-center justify-center transition-all duration-200 shrink-0">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <!-- 메시지 영역 -->
        <div ref="messageBox" class="flex-1 overflow-y-auto px-4 py-4 bg-slate-50 custom-scrollbar">

          <!-- 환영 화면 (메시지 없을 때) -->
          <div v-if="messages.length === 0" class="flex flex-col items-center justify-center h-full text-center gap-4 pb-2">
            <!-- 아이콘 뱃지 -->
            <div class="relative">
              <div class="w-16 h-16 bg-gradient-to-br from-violet-100 to-indigo-100 rounded-2xl flex items-center justify-center shadow-sm">
                <svg class="w-8 h-8 text-indigo-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
                    d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"/>
                </svg>
              </div>
              <div class="absolute -top-1 -right-1 w-4 h-4 bg-green-400 rounded-full border-2 border-white shadow-sm"></div>
            </div>

            <div>
              <p class="font-bold text-gray-700 text-base">안녕하세요! 👋</p>
              <p class="text-sm text-gray-500 mt-1.5 leading-relaxed">학생 성적, 출결, 상담 내역 등을<br/>AI로 분석해드립니다</p>
            </div>

            <!-- 추천 질문 -->
            <div class="w-full space-y-2">
              <p class="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-3">추천 질문</p>
              <button v-for="q in suggestions" :key="q"
                @click="fillSuggestion(q)"
                class="w-full text-left text-xs px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl
                       hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700
                       transition-all duration-200 flex items-center gap-2.5 group shadow-sm">
                <span class="text-indigo-300 group-hover:text-indigo-500 transition-colors text-base leading-none">✦</span>
                <span>{{ q }}</span>
              </button>
            </div>
          </div>

          <!-- 메시지 목록 -->
          <div v-else class="space-y-4">
            <template v-for="(msg, i) in messages" :key="i">

              <!-- 사용자 메시지 -->
              <div v-if="msg.role === 'user'" class="flex justify-end items-end gap-2">
                <div class="max-w-[78%] bg-gradient-to-br from-violet-600 to-indigo-600 text-white
                            rounded-2xl rounded-br-sm px-4 py-2.5 text-sm leading-relaxed
                            shadow-lg shadow-indigo-200/60 whitespace-pre-wrap">
                  {{ msg.content }}
                </div>
                <div class="w-7 h-7 bg-indigo-100 rounded-full flex items-center justify-center shrink-0
                            text-[11px] font-bold text-indigo-600 border border-indigo-200">
                  나
                </div>
              </div>

              <!-- AI 메시지 -->
              <div v-else class="flex justify-start items-end gap-2">
                <div class="w-7 h-7 bg-gradient-to-br from-violet-500 to-indigo-600 rounded-full
                            flex items-center justify-center shrink-0 shadow-sm">
                  <svg class="w-3.5 h-3.5 text-white" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 2a2 2 0 012 2c0 .74-.4 1.39-1 1.73V7h1a7 7 0 017 7h1a1 1 0 010 2h-1v1a2 2 0 01-2 2H5a2 2 0 01-2-2v-1H2a1 1 0 010-2h1a7 7 0 017-7h1V5.73c-.6-.34-1-.99-1-1.73a2 2 0 012-2z"/>
                  </svg>
                </div>
                <div class="max-w-[78%] bg-white border border-gray-200 text-gray-800
                            rounded-2xl rounded-bl-sm px-4 py-2.5 text-sm leading-relaxed shadow-sm">
                  <!-- 로딩 도트 -->
                  <div v-if="msg.loading" class="flex gap-1.5 items-center py-0.5 px-0.5">
                    <span class="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style="animation-delay:0ms"></span>
                    <span class="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style="animation-delay:150ms"></span>
                    <span class="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style="animation-delay:300ms"></span>
                  </div>
                  <template v-else>
                    <span class="whitespace-pre-wrap">{{ msg.content }}</span>
                    <!-- 검색 출처 -->
                    <div v-if="msg.sources?.length" class="mt-2 pt-2 border-t border-gray-100 flex flex-wrap gap-1">
                      <span v-for="s in msg.sources" :key="s.name + s.type"
                        class="text-[10px] px-1.5 py-0.5 bg-indigo-50 text-indigo-500 rounded-md">
                        {{ s.type === 'student' ? '📊' : '💬' }} {{ s.name }}
                      </span>
                    </div>
                  </template>
                </div>
              </div>

            </template>
          </div>
        </div>

        <!-- 입력 영역 -->
        <div class="px-4 py-3 bg-white border-t border-gray-100 shrink-0">
          <div class="flex gap-2 items-end bg-gray-50 rounded-2xl px-3.5 py-2.5 border border-gray-200
                      focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100
                      transition-all duration-200">
            <textarea
              v-model="input"
              @keydown.enter.exact.prevent="send"
              placeholder="무엇이든 물어보세요..."
              rows="1"
              class="flex-1 resize-none text-sm bg-transparent focus:outline-none max-h-24
                     leading-relaxed text-gray-700 placeholder-gray-400"
              :disabled="loading"
            ></textarea>
            <button @click="send" :disabled="!input.trim() || loading"
              :class="input.trim() && !loading
                ? 'bg-gradient-to-br from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 shadow-md shadow-indigo-200/70'
                : 'bg-gray-200 cursor-not-allowed'"
              class="w-8 h-8 rounded-xl flex items-center justify-center transition-all duration-200 shrink-0 self-end">
              <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/>
              </svg>
            </button>
          </div>
          <p class="text-[11px] text-gray-400 mt-1.5 text-center">Enter 전송 · Shift+Enter 줄바꿈</p>
        </div>

      </div>
    </Transition>

    <!-- 플로팅 버튼 -->
    <button @click="open = !open"
      :class="open
        ? 'bg-gray-500 hover:bg-gray-600 scale-95'
        : 'bg-gradient-to-br from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700'"
      class="relative w-14 h-14 rounded-2xl shadow-xl flex items-center justify-center
             transition-all duration-300 text-white"
      style="box-shadow: 0 8px 25px -5px rgba(99,102,241,0.5);">

      <!-- 펄스 링 (닫혔을 때) -->
      <span v-if="!open"
        class="absolute inset-0 rounded-2xl bg-indigo-400 animate-ping opacity-20 pointer-events-none">
      </span>

      <!-- 챗 아이콘 -->
      <svg v-if="!open" class="w-6 h-6 relative z-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
          d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/>
      </svg>
      <!-- 닫기 아이콘 -->
      <svg v-else class="w-6 h-6 relative z-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12"/>
      </svg>
    </button>

  </div>
</template>

<script setup>
import { ref, nextTick } from 'vue';
import api from '../api/axios';

const open = ref(false);
const input = ref('');
const loading = ref(false);
const messages = ref([]);
const messageBox = ref(null);

// Claude API에 보낼 대화 히스토리 (user/assistant 교대)
const history = ref([]);

const suggestions = [
  '이수빈 학생 학습 현황 요약해줘',
  '수학 성적이 가장 부진한 학생은?',
  '이번 학기 출결이 나쁜 학생 목록 알려줘',
  '최근 상담이 필요한 학생 추천해줘',
];

function fillSuggestion(q) {
  input.value = q;
  send();
}

async function scrollToBottom() {
  await nextTick();
  if (messageBox.value) messageBox.value.scrollTop = messageBox.value.scrollHeight;
}

async function send() {
  const text = input.value.trim();
  if (!text || loading.value) return;

  messages.value.push({ role: 'user', content: text });
  input.value = '';
  loading.value = true;
  await scrollToBottom();

  messages.value.push({ role: 'assistant', content: '', loading: true });
  await scrollToBottom();

  try {
    const { data } = await api.post('/api/chat', {
      question: text,
      history: history.value,
    });

    messages.value[messages.value.length - 1] = {
      role: 'assistant',
      content: data.answer,
      sources: data.sources ?? [],
      loading: false,
    };

    // 대화 히스토리 누적 (Claude 다음 요청에 사용)
    history.value.push({ role: 'user', content: text });
    history.value.push({ role: 'assistant', content: data.answer });

    // 히스토리 최대 10턴 유지
    if (history.value.length > 20) history.value = history.value.slice(-20);

  } catch (e) {
    console.error('[챗봇 오류]', e?.response?.data ?? e?.message ?? e);
    messages.value[messages.value.length - 1] = {
      role: 'assistant',
      content: '오류가 발생했습니다. 다시 시도해주세요.',
      loading: false,
    };
  } finally {
    loading.value = false;
    await scrollToBottom();
  }
}
</script>

<style scoped>
/* 창 열기/닫기 애니메이션 */
.chat-slide-enter-active {
  transition: all 0.32s cubic-bezier(0.16, 1, 0.3, 1);
}
.chat-slide-leave-active {
  transition: all 0.2s ease-in;
}
.chat-slide-enter-from {
  opacity: 0;
  transform: translateY(24px) scale(0.94);
}
.chat-slide-leave-to {
  opacity: 0;
  transform: translateY(12px) scale(0.97);
}

/* 커스텀 스크롤바 */
.custom-scrollbar::-webkit-scrollbar {
  width: 4px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: #e2e8f0;
  border-radius: 9999px;
}
.custom-scrollbar::-webkit-scrollbar-thumb:hover {
  background: #cbd5e1;
}
</style>
