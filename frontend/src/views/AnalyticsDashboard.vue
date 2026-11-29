<template>
  <div class="min-h-screen bg-slate-50">
    <!-- 헤더 -->
    <header class="bg-white border-b border-gray-200 shadow-sm sticky top-0 z-10">
      <div class="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
            <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
            </svg>
          </div>
          <span class="font-bold text-gray-900 text-lg">학생 관리 시스템</span>
        </div>
        <div class="flex items-center gap-2">
          <button @click="router.push('/')"
            class="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition">학생 목록</button>
          <button
            class="px-3 py-1.5 text-sm bg-indigo-600 text-white rounded-lg font-medium">분석 대시보드</button>
          <button @click="router.push('/counseling')"
            class="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition">상담 내역</button>
          <div class="w-px h-5 bg-gray-200 mx-1"></div>
          <span class="text-sm text-gray-600 font-medium">{{ authStore.user?.name }}</span>
          <button @click="logout" class="px-3 py-1.5 text-sm bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg transition">로그아웃</button>
        </div>
      </div>
    </header>

    <main class="max-w-7xl mx-auto px-6 py-8">
      <!-- 타이틀 + 반 선택 -->
      <div class="flex items-center justify-between mb-6">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">분석 대시보드</h2>
          <p class="text-sm text-gray-500 mt-1">학생 데이터를 기반으로 한 학습 현황 분석</p>
        </div>
        <div class="flex gap-1 bg-white border border-gray-200 rounded-xl p-1 shadow-sm">
          <button v-for="c in classList" :key="`${c.grade_year}-${c.class_num}`"
            @click="selectClass(c)"
            :class="selected?.grade_year === c.grade_year && selected?.class_num === c.class_num
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'"
            class="px-5 py-2 rounded-lg text-sm font-medium transition">
            {{ c.grade_year }}학년 {{ c.class_num }}반
          </button>
        </div>
      </div>

      <!-- 로딩 -->
      <div v-if="loading" class="flex flex-col items-center justify-center py-32 gap-3">
        <div class="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
        <p class="text-sm text-gray-500">데이터를 불러오는 중...</p>
      </div>

      <template v-else>
        <!-- ── KPI 카드 ── -->
        <div class="grid grid-cols-4 gap-4 mb-6">
          <div v-for="kpi in kpis" :key="kpi.label"
            class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <div class="flex items-start justify-between">
              <div>
                <p class="text-xs font-medium text-gray-500 mb-1">{{ kpi.label }}</p>
                <p class="text-3xl font-bold" :class="kpi.color">{{ kpi.value }}</p>
                <p class="text-xs text-gray-400 mt-1">{{ kpi.sub }}</p>
              </div>
              <div class="w-10 h-10 rounded-xl flex items-center justify-center" :class="kpi.bg">
                <svg class="w-5 h-5" :class="kpi.iconColor" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="kpi.icon"/>
                </svg>
              </div>
            </div>
          </div>
        </div>

        <!-- ── Row 2: 레이더 + 학생별 성적 비교 ── -->
        <div class="grid grid-cols-2 gap-4 mb-4">
          <!-- 과목별 반 평균 레이더 -->
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h3 class="text-sm font-semibold text-gray-700 mb-4">과목별 반 평균 (최근 학기)</h3>
            <div class="relative h-64">
              <canvas ref="radarRef"></canvas>
            </div>
          </div>

          <!-- 학생별 성적 비교 -->
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-sm font-semibold text-gray-700">학생별 최근 평균 점수</h3>
              <div class="flex items-center gap-3 text-xs text-gray-400">
                <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block"></span>정상</span>
                <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block"></span>주의</span>
                <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-red-400 inline-block"></span>위험</span>
              </div>
            </div>
            <div class="relative h-64">
              <canvas ref="studentBarRef"></canvas>
            </div>
          </div>
        </div>

        <!-- ── Row 3: 학기별 성적 추이 (full width) ── -->
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 mb-4">
          <h3 class="text-sm font-semibold text-gray-700 mb-4">학기별 과목 성적 추이</h3>
          <div class="relative h-64">
            <canvas ref="lineRef"></canvas>
          </div>
        </div>

        <!-- ── Row 4: 출결 + 기초학력 미달 + 추이 분포 ── -->
        <div class="grid grid-cols-3 gap-4 mb-4">
          <!-- 출결 현황 -->
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h3 class="text-sm font-semibold text-gray-700 mb-1">출결 현황 (누적)</h3>
            <p class="text-xs text-gray-400 mb-4">총 {{ totalAttendance }}건</p>
            <div class="relative h-52">
              <canvas ref="attendanceRef"></canvas>
            </div>
          </div>

          <!-- 과목별 기초학력 미달률 -->
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h3 class="text-sm font-semibold text-gray-700 mb-4">과목별 기초학력 미달률 (최근 학기)</h3>
            <div class="relative h-52">
              <canvas ref="belowBasicRef"></canvas>
            </div>
          </div>

          <!-- 성적 추이 분포 -->
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h3 class="text-sm font-semibold text-gray-700 mb-1">과목별 성적 추이 분포</h3>
            <p class="text-xs text-gray-400 mb-4">총 {{ trends.length }}개 과목·학생 조합</p>
            <div class="relative h-52">
              <canvas ref="trendRef"></canvas>
            </div>
          </div>
        </div>

        <!-- ── Row 5: 위험도별 학생 분포 + 등급 분포 ── -->
        <div class="grid grid-cols-2 gap-4 mb-4">
          <!-- 위험도별 학생 분포 -->
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h3 class="text-sm font-semibold text-gray-700 mb-4">학생별 위험도 점수</h3>
            <div class="relative h-48">
              <canvas ref="riskBarRef"></canvas>
            </div>
          </div>

          <!-- 최근 학기 등급 분포 (전 과목 합산) -->
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h3 class="text-sm font-semibold text-gray-700 mb-4">최근 학기 등급 분포 (전 과목)</h3>
            <div class="h-48">
              <canvas ref="gradeDistRef"></canvas>
            </div>
          </div>
        </div>

        <!-- ── 위험 학생 목록 ── -->
        <div v-if="riskStudents.length > 0" class="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h3 class="text-sm font-semibold text-gray-700 mb-4">
            관찰 필요 학생
            <span class="ml-2 px-2 py-0.5 text-xs font-bold bg-red-100 text-red-600 rounded-full">{{ riskStudents.length }}명</span>
          </h3>
          <div class="grid grid-cols-3 gap-3">
            <div v-for="s in riskStudents" :key="s.name"
              class="rounded-xl border p-4 flex items-start gap-3"
              :class="s.risk_level === 'high' ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'">
              <div class="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold shrink-0"
                :class="s.risk_level === 'high' ? 'bg-red-500' : 'bg-amber-500'">
                {{ s.name.charAt(0) }}
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="font-semibold text-gray-900 text-sm">{{ s.name }}</span>
                  <span class="text-xs px-1.5 py-0.5 rounded-full font-medium"
                    :class="s.risk_level === 'high' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'">
                    {{ s.risk_level === 'high' ? '위험' : '주의' }}
                  </span>
                </div>
                <div class="mt-1.5 space-y-0.5 text-xs text-gray-500">
                  <p>평균 <span class="font-medium text-gray-700">{{ s.latest_avg }}점</span></p>
                  <p>결석 <span class="font-medium text-gray-700">{{ s.attendance?.absence ?? 0 }}회</span>
                    · 상담 <span class="font-medium text-gray-700">{{ s.counseling_count }}회</span></p>
                  <p>취약 과목 <span class="font-medium text-indigo-600">{{ s.weak_subject }}</span></p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 위험 학생 없을 때 -->
        <div v-else class="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 flex items-center gap-3">
          <div class="w-9 h-9 bg-emerald-100 rounded-xl flex items-center justify-center shrink-0">
            <svg class="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
          </div>
          <div>
            <p class="text-sm font-semibold text-emerald-800">관찰 필요 학생 없음</p>
            <p class="text-xs text-emerald-600 mt-0.5">현재 이 반의 모든 학생이 안정적인 상태입니다.</p>
          </div>
        </div>

      </template>
    </main>

    <!-- AI 챗봇 -->
    <AiChatbot />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { Chart } from 'chart.js/auto';
import api from '../api/axios';
import AiChatbot from '../components/AiChatbot.vue';

const router    = useRouter();
const authStore = useAuthStore();

// ── State ──
const loading   = ref(true);
const classList = ref([]);
const selected  = ref(null);
const students  = ref([]);
const subjects  = ref([]);
const trends    = ref([]);
const classSummaries = ref([]);

// ── Canvas refs ──
const radarRef      = ref(null);
const studentBarRef = ref(null);
const lineRef       = ref(null);
const attendanceRef = ref(null);
const belowBasicRef = ref(null);
const trendRef      = ref(null);
const riskBarRef    = ref(null);
const gradeDistRef  = ref(null);

// ── Chart instances ──
const charts = {};

// ── Colors ──
const C = {
  indigo:  (a) => `rgba(99,102,241,${a})`,
  emerald: (a) => `rgba(16,185,129,${a})`,
  amber:   (a) => `rgba(245,158,11,${a})`,
  red:     (a) => `rgba(239,68,68,${a})`,
  violet:  (a) => `rgba(139,92,246,${a})`,
  blue:    (a) => `rgba(59,130,246,${a})`,
  pink:    (a) => `rgba(236,72,153,${a})`,
};
const PALETTE = [C.indigo, C.emerald, C.amber, C.red, C.violet, C.blue, C.pink];

// ── Computed ──
const currentClass = computed(() =>
  classSummaries.value.find(c => c.grade_year === selected.value?.grade_year && c.class_num === selected.value?.class_num)
);
const latestSem = computed(() => currentClass.value?.semester_stats?.[0]);
const riskStudents = computed(() =>
  students.value.filter(s => s.risk_level !== 'low').sort((a, b) => b.risk_score - a.risk_score)
);
const totalAttendance = computed(() => {
  const a = currentClass.value?.attendance ?? {};
  return (a.absence ?? 0) + (a.late ?? 0) + (a.early_leave ?? 0) + (a.leave ?? 0);
});

const kpis = computed(() => [
  {
    label: '반 전체 평균',
    value: latestSem.value?.overall_avg ? `${latestSem.value.overall_avg}점` : '-',
    sub: `${latestSem.value?.year ?? ''}년 ${latestSem.value?.semester ?? ''}학기`,
    color: 'text-indigo-600', bg: 'bg-indigo-50', iconColor: 'text-indigo-500',
    icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
  },
  {
    label: '관찰 필요 학생',
    value: `${riskStudents.value.length}명`,
    sub: `전체 ${students.value.length}명 중`,
    color: riskStudents.value.length > 0 ? 'text-red-500' : 'text-emerald-600',
    bg: riskStudents.value.length > 0 ? 'bg-red-50' : 'bg-emerald-50',
    iconColor: riskStudents.value.length > 0 ? 'text-red-400' : 'text-emerald-500',
    icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
  },
  {
    label: '총 결석',
    value: `${currentClass.value?.attendance?.absence ?? 0}건`,
    sub: `지각 ${currentClass.value?.attendance?.late ?? 0}건 포함`,
    color: 'text-amber-600', bg: 'bg-amber-50', iconColor: 'text-amber-500',
    icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  },
  {
    label: '총 상담 건수',
    value: `${currentClass.value?.counseling_count ?? 0}건`,
    sub: '누적 기준',
    color: 'text-violet-600', bg: 'bg-violet-50', iconColor: 'text-violet-500',
    icon: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
  },
]);

// ── Chart builders ──
function destroyAll() {
  Object.values(charts).forEach(c => c?.destroy());
  Object.keys(charts).forEach(k => delete charts[k]);
}

function buildRadar() {
  if (!radarRef.value || !latestSem.value) return;
  const data = latestSem.value.subject_avgs ?? [];
  charts.radar = new Chart(radarRef.value, {
    type: 'radar',
    data: {
      labels: data.map(s => s.subject_name),
      datasets: [{
        label: '반 평균',
        data: data.map(s => s.avg_score),
        backgroundColor: C.indigo(0.15),
        borderColor: C.indigo(1),
        pointBackgroundColor: C.indigo(1),
        pointRadius: 4,
        borderWidth: 2,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: { r: { min: 0, max: 100, ticks: { stepSize: 25, font: { size: 10 } }, pointLabels: { font: { size: 11 } } } },
      plugins: { legend: { display: false } },
    },
  });
}

function buildStudentBar() {
  if (!studentBarRef.value) return;
  const sorted = [...students.value].sort((a, b) => (b.latest_avg ?? 0) - (a.latest_avg ?? 0));
  charts.studentBar = new Chart(studentBarRef.value, {
    type: 'bar',
    data: {
      labels: sorted.map(s => s.name),
      datasets: [{
        label: '최근 학기 평균',
        data: sorted.map(s => s.latest_avg ?? 0),
        backgroundColor: sorted.map(s =>
          s.risk_level === 'high'   ? C.red(0.75) :
          s.risk_level === 'medium' ? C.amber(0.75) : C.emerald(0.75)
        ),
        borderRadius: 6,
      }],
    },
    options: {
      indexAxis: 'y',
      responsive: true, maintainAspectRatio: false,
      scales: {
        x: { min: 0, max: 100, grid: { color: 'rgba(0,0,0,0.04)' }, ticks: { font: { size: 11 } } },
        y: { grid: { display: false }, ticks: { font: { size: 12 } } },
      },
      plugins: { legend: { display: false } },
    },
  });
}

function buildLine() {
  if (!lineRef.value) return;
  const semSet = [...new Set(subjects.value.map(s => `${s.year}_${s.semester}`))].sort();
  const semLabels = semSet.map(k => { const [y, s] = k.split('_'); return `${y}년 ${s}학기`; });
  const subjectNames = [...new Set(subjects.value.map(s => s.subject_name))];

  charts.line = new Chart(lineRef.value, {
    type: 'line',
    data: {
      labels: semLabels,
      datasets: subjectNames.map((name, i) => ({
        label: name,
        data: semSet.map(key => {
          const [year, sem] = key.split('_').map(Number);
          return subjects.value.find(s => s.subject_name === name && s.year === year && s.semester === sem)?.avg_score ?? null;
        }),
        borderColor: PALETTE[i % PALETTE.length](1),
        backgroundColor: PALETTE[i % PALETTE.length](0.08),
        tension: 0.3, borderWidth: 2.5, pointRadius: 5,
        spanGaps: true,
      })),
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        y: { min: 0, max: 100, grid: { color: 'rgba(0,0,0,0.04)' }, ticks: { font: { size: 11 } } },
        x: { grid: { display: false }, ticks: { font: { size: 11 } } },
      },
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } },
    },
  });
}

function buildAttendance() {
  if (!attendanceRef.value) return;
  const a = currentClass.value?.attendance ?? {};
  charts.attendance = new Chart(attendanceRef.value, {
    type: 'doughnut',
    data: {
      labels: ['결석', '지각', '조퇴', '결과'],
      datasets: [{
        data: [a.absence ?? 0, a.late ?? 0, a.early_leave ?? 0, a.leave ?? 0],
        backgroundColor: [C.red(0.8), C.amber(0.8), C.violet(0.8), C.blue(0.8)],
        borderWidth: 0, hoverOffset: 8,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '68%',
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } },
        tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${ctx.raw}건` } },
      },
    },
  });
}

function buildBelowBasic() {
  if (!belowBasicRef.value || !latestSem.value) return;
  const latest = subjects.value.filter(s => s.year === latestSem.value.year && s.semester === latestSem.value.semester);
  charts.belowBasic = new Chart(belowBasicRef.value, {
    type: 'bar',
    data: {
      labels: latest.map(s => s.subject_name),
      datasets: [{
        label: '미달률 (%)',
        data: latest.map(s => s.below_basic_rate ?? 0),
        backgroundColor: latest.map(s =>
          (s.below_basic_rate ?? 0) > 30 ? C.red(0.8) :
          (s.below_basic_rate ?? 0) > 0  ? C.amber(0.8) : C.emerald(0.8)
        ),
        borderRadius: 6,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        y: { min: 0, max: 100, grid: { color: 'rgba(0,0,0,0.04)' }, ticks: { callback: v => v + '%', font: { size: 11 } } },
        x: { grid: { display: false }, ticks: { font: { size: 11 } } },
      },
      plugins: { legend: { display: false } },
    },
  });
}

function buildTrend() {
  if (!trendRef.value) return;
  const improving = trends.value.filter(t => t.trend === 'improving').length;
  const stable    = trends.value.filter(t => t.trend === 'stable').length;
  const declining = trends.value.filter(t => t.trend === 'declining').length;
  charts.trend = new Chart(trendRef.value, {
    type: 'doughnut',
    data: {
      labels: ['향상', '유지', '하락'],
      datasets: [{
        data: [improving, stable, declining],
        backgroundColor: [C.emerald(0.8), C.blue(0.8), C.red(0.8)],
        borderWidth: 0, hoverOffset: 8,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '68%',
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } },
        tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${ctx.raw}개` } },
      },
    },
  });
}

function buildRiskBar() {
  if (!riskBarRef.value) return;
  const sorted = [...students.value].sort((a, b) => b.risk_score - a.risk_score);
  charts.riskBar = new Chart(riskBarRef.value, {
    type: 'bar',
    data: {
      labels: sorted.map(s => s.name),
      datasets: [{
        label: '위험도 점수',
        data: sorted.map(s => s.risk_score),
        backgroundColor: sorted.map(s =>
          s.risk_level === 'high'   ? C.red(0.8) :
          s.risk_level === 'medium' ? C.amber(0.8) : C.emerald(0.8)
        ),
        borderRadius: 6,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        y: { min: 0, max: 10, ticks: { stepSize: 2, font: { size: 11 } }, grid: { color: 'rgba(0,0,0,0.04)' } },
        x: { grid: { display: false }, ticks: { font: { size: 12 } } },
      },
      plugins: { legend: { display: false } },
    },
  });
}

function buildGradeDist() {
  if (!gradeDistRef.value || !latestSem.value) return;
  const latest = subjects.value.filter(s => s.year === latestSem.value.year && s.semester === latestSem.value.semester);
  const merged = {};
  latest.forEach(s => {
    Object.entries(s.grade_distribution ?? {}).forEach(([grade, cnt]) => {
      merged[grade] = (merged[grade] ?? 0) + cnt;
    });
  });
  const labels = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].filter(g => merged[g]);
  charts.gradeDist = new Chart(gradeDistRef.value, {
    type: 'bar',
    data: {
      labels: labels.map(g => `${g}등급`),
      datasets: [{
        label: '학생 수',
        data: labels.map(g => merged[g] ?? 0),
        backgroundColor: labels.map(g =>
          g <= '2' ? C.emerald(0.8) : g <= '4' ? C.blue(0.8) : g <= '6' ? C.amber(0.8) : C.red(0.8)
        ),
        borderRadius: 6,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: {
        y: { ticks: { stepSize: 1, font: { size: 11 } }, grid: { color: 'rgba(0,0,0,0.04)' } },
        x: { grid: { display: false }, ticks: { font: { size: 11 } } },
      },
      plugins: { legend: { display: false } },
    },
  });
}

async function buildAllCharts() {
  destroyAll();
  await nextTick();
  buildRadar();
  buildStudentBar();
  buildLine();
  buildAttendance();
  buildBelowBasic();
  buildTrend();
  buildRiskBar();
  buildGradeDist();
}

// ── Data loading ──
async function selectClass(c) {
  selected.value = { grade_year: c.grade_year, class_num: c.class_num };
  await loadData();
}

async function loadData() {
  if (!selected.value) return;
  loading.value = true;
  const { grade_year, class_num } = selected.value;
  try {
    const [classRes, studentRes, subjectRes, trendRes] = await Promise.all([
      api.get('/api/analytics/class'),
      api.get(`/api/analytics/students?grade_year=${grade_year}&class_num=${class_num}`),
      api.get(`/api/analytics/subjects?grade_year=${grade_year}&class_num=${class_num}`),
      api.get(`/api/analytics/trends?grade_year=${grade_year}&class_num=${class_num}`),
    ]);
    classSummaries.value = classRes.data;
    students.value  = studentRes.data;
    subjects.value  = subjectRes.data;
    trends.value    = trendRes.data;
    loading.value = false;   // canvas가 DOM에 먼저 마운트되어야 함
    await nextTick();
    await buildAllCharts();
  } catch {
    loading.value = false;
  }
}

onMounted(async () => {
  const { data } = await api.get('/api/analytics/class');
  classSummaries.value = data;
  classList.value = data.map(c => ({ grade_year: c.grade_year, class_num: c.class_num }));
  if (data.length > 0) await selectClass(data[0]);
});

onUnmounted(destroyAll);

const logout = async () => {
  await authStore.logout();
  router.push('/login');
};
</script>
