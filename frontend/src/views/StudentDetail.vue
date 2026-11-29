<template>
  <div class="min-h-screen bg-slate-50">

    <!-- 상단 헤더 -->
    <header class="bg-white border-b border-gray-200 shadow-sm sticky top-0 z-10">
      <div class="max-w-5xl mx-auto px-6 py-4 flex items-center gap-4">
        <NotificationBell />
        <!-- 보고서 다운로드 드롭다운 -->
        <div class="relative" ref="reportMenuRef">
          <button @click="reportMenuOpen = !reportMenuOpen"
            class="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-medium rounded-lg transition">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/>
            </svg>
            보고서
          </button>
          <div v-if="reportMenuOpen"
            class="absolute right-0 top-full mt-1 w-52 bg-white rounded-xl border border-gray-200 shadow-xl z-20 py-1">
            <button @click="exportGrades" class="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2">
              <span class="text-xs px-1.5 py-0.5 bg-indigo-100 text-indigo-600 rounded font-mono">xlsx</span>
              성적 보고서
            </button>
            <button @click="exportCounselings" class="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2">
              <span class="text-xs px-1.5 py-0.5 bg-indigo-100 text-indigo-600 rounded font-mono">xlsx</span>
              상담 내역 보고서
            </button>
            <button @click="exportFeedbacks" class="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2">
              <span class="text-xs px-1.5 py-0.5 bg-indigo-100 text-indigo-600 rounded font-mono">xlsx</span>
              피드백 요약 보고서
            </button>
            <hr class="my-1 border-gray-100"/>
            <button @click="exportFull" class="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2">
              <span class="text-xs px-1.5 py-0.5 bg-emerald-100 text-emerald-600 rounded font-mono">xlsx</span>
              전체 종합 보고서
            </button>
            <button @click="printPDF" class="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2">
              <span class="text-xs px-1.5 py-0.5 bg-red-100 text-red-600 rounded font-mono">pdf</span>
              인쇄 / PDF 저장
            </button>
          </div>
        </div>
        <button @click="router.push('/')" class="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 transition">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7"/>
          </svg>
          목록으로
        </button>
        <div class="h-5 w-px bg-gray-200"></div>
        <div v-if="student" class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-sm">
            {{ student.name?.charAt(0) }}
          </div>
          <div>
            <span class="font-bold text-gray-900">{{ student.name }}</span>
            <span class="ml-2 text-sm text-gray-500">{{ student.grade_year }}학년 {{ student.class_num }}반 {{ student.student_num }}번</span>
          </div>
        </div>
        <div v-else class="text-sm text-gray-400">로딩 중...</div>
      </div>
    </header>

    <div class="max-w-5xl mx-auto px-6 py-6">

      <!-- 탭 -->
      <div class="flex gap-1 bg-white border border-gray-200 rounded-xl p-1 shadow-sm mb-6 overflow-x-auto">
        <button v-for="tab in tabs" :key="tab.key"
          @click="activeTab = tab.key"
          :class="activeTab === tab.key
            ? 'bg-indigo-600 text-white shadow-sm'
            : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'"
          class="flex-1 min-w-max px-4 py-2 rounded-lg text-sm font-medium transition whitespace-nowrap">
          {{ tab.label }}
        </button>
      </div>

      <!-- ① 성적 관리 -->
      <div v-if="activeTab === 'grades'" class="space-y-4">
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div class="flex items-center gap-2 text-sm">
              <select v-model="gradeYear" @change="loadGrades"
                class="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option v-for="y in yearOptions" :key="y" :value="y">{{ y }}년</option>
              </select>
              <select v-model="gradeSemester" @change="loadGrades"
                class="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option :value="1">1학기</option>
                <option :value="2">2학기</option>
              </select>
            </div>
            <div v-if="isTeacher" class="flex gap-2">
              <button v-if="!editingGrades" @click="startEditGrades"
                class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 transition text-gray-700">
                수정하기
              </button>
              <template v-else>
                <button @click="saveGrades" class="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition">저장</button>
                <button @click="cancelGrades" class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 transition text-gray-600">취소</button>
              </template>
            </div>
          </div>

          <!-- 레이더 차트 + 요약 -->
          <div v-if="gradesEdit.length > 0" class="flex flex-col md:flex-row gap-6 mb-6 items-center">
            <div class="w-64 h-64 shrink-0">
              <canvas ref="radarCanvas"></canvas>
            </div>
            <div class="flex gap-6">
              <div class="text-center p-4 bg-indigo-50 rounded-xl">
                <p class="text-xs text-gray-500 mb-1">총점</p>
                <p class="text-2xl font-bold text-indigo-600">{{ totalScore }}</p>
              </div>
              <div class="text-center p-4 bg-violet-50 rounded-xl">
                <p class="text-xs text-gray-500 mb-1">평균</p>
                <p class="text-2xl font-bold text-violet-600">{{ average }}</p>
              </div>
            </div>
          </div>

          <!-- 성적 테이블 -->
          <table class="w-full text-sm">
            <thead>
              <tr class="bg-gray-50 border-y border-gray-200">
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">과목</th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">점수</th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">등급</th>
                <th v-if="editingGrades" class="px-4 py-3 w-10"></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="(g, i) in gradesEdit" :key="i" class="hover:bg-slate-50">
                <td class="px-4 py-3">
                  <span v-if="!editingGrades" class="font-medium text-gray-800">{{ g.subject_name }}</span>
                  <input v-else v-model="g.subject_name" class="w-full px-2 py-1 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"/>
                </td>
                <td class="px-4 py-3">
                  <span v-if="!editingGrades" class="text-gray-700">{{ g.score }}</span>
                  <input v-else type="number" v-model="g.score" min="0" max="100" class="w-20 px-2 py-1 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"/>
                </td>
                <td class="px-4 py-3">
                  <span class="px-2 py-0.5 rounded-full text-xs font-semibold"
                    :class="Number(g.score) >= 80 ? 'bg-emerald-100 text-emerald-700' : Number(g.score) >= 60 ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-600'">
                    {{ calcGradeLevel(g.score) }}등급
                  </span>
                </td>
                <td v-if="editingGrades" class="px-4 py-3">
                  <button @click="gradesEdit.splice(i, 1)" class="text-red-400 hover:text-red-600 text-lg leading-none">×</button>
                </td>
              </tr>
              <tr v-if="gradesEdit.length === 0">
                <td colspan="4" class="px-4 py-10 text-center text-gray-400 text-sm">성적 데이터가 없습니다.</td>
              </tr>
            </tbody>
          </table>
          <button v-if="editingGrades" @click="gradesEdit.push({ subject_name: '', score: 0 })"
            class="mt-3 w-full py-2.5 border-2 border-dashed border-gray-200 rounded-xl text-sm text-gray-400 hover:border-indigo-300 hover:text-indigo-500 transition">
            + 과목 추가
          </button>
        </div>
      </div>

      <!-- ② 상담 내역 -->
      <div v-if="activeTab === 'counselings'" class="space-y-4">
        <!-- 필터 -->
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4 flex flex-wrap items-center gap-3 text-sm">
          <span class="text-xs font-semibold text-gray-500 uppercase">기간</span>
          <input type="date" v-model="counselingFilter.startDate" @change="loadCounselings" class="px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"/>
          <span class="text-gray-400">~</span>
          <input type="date" v-model="counselingFilter.endDate" @change="loadCounselings" class="px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"/>
          <button @click="resetFilter(counselingFilter, loadCounselings)" class="px-3 py-1.5 text-xs text-gray-500 bg-gray-100 hover:bg-gray-200 rounded-lg transition">초기화</button>
        </div>

        <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <div class="flex items-center justify-between mb-4">
            <span class="text-sm text-gray-500">{{ counselings.length }}건</span>
            <button v-if="isTeacher" @click="showAddCounseling = !showAddCounseling"
              class="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition">
              + 상담 추가
            </button>
          </div>

          <!-- 추가 폼 -->
          <div v-if="showAddCounseling" class="mb-5 p-4 bg-indigo-50 border border-indigo-100 rounded-xl space-y-3">
            <h4 class="font-semibold text-gray-800 text-sm">새 상담 기록</h4>
            <div class="grid grid-cols-1 gap-3">
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">상담 일자</label>
                <input type="date" v-model="newCounseling.counseling_date" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"/>
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">주요 내용</label>
                <textarea v-model="newCounseling.main_content" rows="3" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white resize-none"></textarea>
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">다음 계획</label>
                <textarea v-model="newCounseling.next_plan" rows="2" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white resize-none"></textarea>
              </div>
              <div class="flex items-center gap-6 text-sm">
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" v-model="newCounseling.is_shared" class="rounded accent-indigo-600"/>
                  <span class="text-gray-700">교사 간 공유</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" v-model="newCounseling.shared_with_parent" class="rounded accent-indigo-600"/>
                  <span class="text-gray-700">학부모 공개</span>
                </label>
              </div>
            </div>
            <div class="flex gap-2 justify-end pt-1">
              <button @click="addCounseling" class="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition">저장</button>
              <button @click="showAddCounseling = false" class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 transition text-gray-600">취소</button>
            </div>
          </div>

          <!-- 목록 -->
          <div class="space-y-3">
            <div v-for="c in counselings" :key="c._id" class="p-4 border border-gray-100 rounded-xl hover:border-indigo-200 transition">
              <div class="flex items-center gap-2 mb-2 flex-wrap">
                <span class="font-medium text-gray-800 text-sm">{{ formatDate(c.counseling_date) }}</span>
                <span v-if="c.is_shared" class="px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded-full text-xs font-medium">교사공유</span>
                <span :class="c.shared_with_parent ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'"
                  class="px-2 py-0.5 rounded-full text-xs font-medium">
                  학부모 {{ c.shared_with_parent ? '공개' : '비공개' }}
                </span>
              </div>
              <p class="text-sm text-gray-700 mb-1"><span class="font-medium">내용:</span> {{ c.main_content }}</p>
              <p v-if="c.next_plan" class="text-sm text-gray-500"><span class="font-medium">다음 계획:</span> {{ c.next_plan }}</p>
            </div>
            <p v-if="counselings.length === 0" class="py-10 text-center text-gray-400 text-sm">상담 내역이 없습니다.</p>
          </div>
        </div>
      </div>

      <!-- ③ 특기사항 -->
      <div v-if="activeTab === 'special-notes'">
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div class="flex items-center gap-2">
              <select v-model="noteYear" @change="loadSpecialNotes" class="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option v-for="y in yearOptions" :key="y" :value="y">{{ y }}년</option>
              </select>
              <select v-model="noteSemester" @change="loadSpecialNotes" class="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option :value="1">1학기</option>
                <option :value="2">2학기</option>
              </select>
            </div>
            <div v-if="isTeacher" class="flex gap-2">
              <button v-if="!editingNotes" @click="startEditNotes" class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 transition text-gray-700">수정하기</button>
              <template v-else>
                <button @click="saveSpecialNotes" class="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition">저장</button>
                <button @click="cancelNotes" class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 transition text-gray-600">취소</button>
              </template>
            </div>
          </div>
          <table class="w-full text-sm">
            <thead>
              <tr class="bg-gray-50 border-y border-gray-200">
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase w-32">분류</th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">내용</th>
                <th v-if="editingNotes" class="w-10"></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="(n, i) in notesEdit" :key="i" class="hover:bg-slate-50">
                <td class="px-4 py-3">
                  <span v-if="!editingNotes" class="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full text-xs font-medium">{{ n.category }}</span>
                  <input v-else v-model="n.category" class="w-full px-2 py-1 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"/>
                </td>
                <td class="px-4 py-3 text-gray-700">
                  <span v-if="!editingNotes">{{ n.content }}</span>
                  <textarea v-else v-model="n.content" rows="2" class="w-full px-2 py-1 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"></textarea>
                </td>
                <td v-if="editingNotes" class="px-4 py-3">
                  <button @click="notesEdit.splice(i, 1)" class="text-red-400 hover:text-red-600 text-lg">×</button>
                </td>
              </tr>
              <tr v-if="notesEdit.length === 0">
                <td colspan="3" class="px-4 py-10 text-center text-gray-400 text-sm">특기사항이 없습니다.</td>
              </tr>
            </tbody>
          </table>
          <button v-if="editingNotes" @click="notesEdit.push({ category: '', content: '' })"
            class="mt-3 w-full py-2.5 border-2 border-dashed border-gray-200 rounded-xl text-sm text-gray-400 hover:border-indigo-300 hover:text-indigo-500 transition">
            + 항목 추가
          </button>
        </div>
      </div>

      <!-- ④ 행동특성 -->
      <div v-if="activeTab === 'behaviors'" class="space-y-4">
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4 flex flex-wrap items-center gap-3 text-sm">
          <span class="text-xs font-semibold text-gray-500 uppercase">기간</span>
          <input type="date" v-model="behaviorFilter.startDate" @change="loadBehaviors" class="px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"/>
          <span class="text-gray-400">~</span>
          <input type="date" v-model="behaviorFilter.endDate" @change="loadBehaviors" class="px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"/>
          <span class="text-xs font-semibold text-gray-500 uppercase ml-2">분류</span>
          <input v-model="behaviorFilter.category" @input="loadBehaviors" placeholder="전체" class="px-3 py-1.5 border border-gray-200 rounded-lg text-sm w-28 focus:outline-none focus:ring-2 focus:ring-indigo-500"/>
          <button @click="resetFilter(behaviorFilter, loadBehaviors)" class="px-3 py-1.5 text-xs text-gray-500 bg-gray-100 hover:bg-gray-200 rounded-lg transition">초기화</button>
        </div>

        <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <div class="flex items-center justify-between mb-4">
            <span class="text-sm text-gray-500">{{ behaviors.length }}건</span>
            <button v-if="isTeacher" @click="showAddBehavior = !showAddBehavior"
              class="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition">+ 기록 추가</button>
          </div>

          <div v-if="showAddBehavior" class="mb-5 p-4 bg-indigo-50 border border-indigo-100 rounded-xl space-y-3">
            <h4 class="font-semibold text-gray-800 text-sm">새 행동 기록</h4>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">날짜</label>
                <input type="date" v-model="newBehavior.date" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"/>
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">분류</label>
                <input v-model="newBehavior.category" placeholder="예: 학습태도, 교우관계" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"/>
              </div>
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1">내용</label>
              <textarea v-model="newBehavior.content" rows="3" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white resize-none"></textarea>
            </div>
            <label class="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" v-model="newBehavior.shared_with_parent" class="rounded accent-indigo-600"/>
              <span class="text-gray-700">학부모 공개</span>
            </label>
            <div class="flex gap-2 justify-end">
              <button @click="addBehavior" class="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition">저장</button>
              <button @click="showAddBehavior = false" class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 transition text-gray-600">취소</button>
            </div>
          </div>

          <div class="space-y-3">
            <div v-for="b in behaviors" :key="b._id" class="p-4 border border-gray-100 rounded-xl hover:border-indigo-200 transition">
              <div class="flex items-center gap-2 mb-2 flex-wrap">
                <span class="font-medium text-gray-800 text-sm">{{ formatDate(b.date) }}</span>
                <span class="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full text-xs font-medium">{{ b.category }}</span>
                <span :class="b.shared_with_parent ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'"
                  class="px-2 py-0.5 rounded-full text-xs font-medium">
                  학부모 {{ b.shared_with_parent ? '공개' : '비공개' }}
                </span>
              </div>
              <p class="text-sm text-gray-700">{{ b.content }}</p>
            </div>
            <p v-if="behaviors.length === 0" class="py-10 text-center text-gray-400 text-sm">행동특성 기록이 없습니다.</p>
          </div>
        </div>
      </div>

      <!-- ⑤ 수업태도 -->
      <div v-if="activeTab === 'attitudes'" class="space-y-4">
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4 flex flex-wrap items-center gap-3 text-sm">
          <span class="text-xs font-semibold text-gray-500 uppercase">기간</span>
          <input type="date" v-model="attitudeFilter.startDate" @change="loadAttitudes" class="px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"/>
          <span class="text-gray-400">~</span>
          <input type="date" v-model="attitudeFilter.endDate" @change="loadAttitudes" class="px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"/>
          <span class="text-xs font-semibold text-gray-500 uppercase ml-2">과목</span>
          <input v-model="attitudeFilter.subject_name" @input="loadAttitudes" placeholder="전체" class="px-3 py-1.5 border border-gray-200 rounded-lg text-sm w-28 focus:outline-none focus:ring-2 focus:ring-indigo-500"/>
          <button @click="resetFilter(attitudeFilter, loadAttitudes)" class="px-3 py-1.5 text-xs text-gray-500 bg-gray-100 hover:bg-gray-200 rounded-lg transition">초기화</button>
        </div>

        <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <div class="flex items-center justify-between mb-4">
            <span class="text-sm text-gray-500">{{ attitudes.length }}건</span>
            <button v-if="isTeacher" @click="showAddAttitude = !showAddAttitude"
              class="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition">+ 기록 추가</button>
          </div>

          <div v-if="showAddAttitude" class="mb-5 p-4 bg-indigo-50 border border-indigo-100 rounded-xl space-y-3">
            <h4 class="font-semibold text-gray-800 text-sm">새 수업태도 기록</h4>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">날짜</label>
                <input type="date" v-model="newAttitude.date" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"/>
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">과목</label>
                <input v-model="newAttitude.subject_name" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"/>
              </div>
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1">평가</label>
              <select v-model="newAttitude.rating" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                <option>매우우수</option><option>우수</option><option>보통</option><option>미흡</option><option>매우미흡</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1">내용</label>
              <textarea v-model="newAttitude.content" rows="3" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white resize-none"></textarea>
            </div>
            <label class="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" v-model="newAttitude.shared_with_parent" class="rounded accent-indigo-600"/>
              <span class="text-gray-700">학부모 공개</span>
            </label>
            <div class="flex gap-2 justify-end">
              <button @click="addAttitude" class="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition">저장</button>
              <button @click="showAddAttitude = false" class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 transition text-gray-600">취소</button>
            </div>
          </div>

          <div class="space-y-3">
            <div v-for="a in attitudes" :key="a._id" class="p-4 border border-gray-100 rounded-xl hover:border-indigo-200 transition">
              <div class="flex items-center gap-2 mb-2 flex-wrap">
                <span class="font-medium text-gray-800 text-sm">{{ formatDate(a.date) }}</span>
                <span class="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full text-xs font-medium">{{ a.subject_name }}</span>
                <span :class="{
                  'bg-emerald-100 text-emerald-700': a.rating === '매우우수' || a.rating === '우수',
                  'bg-amber-100 text-amber-700': a.rating === '보통',
                  'bg-red-100 text-red-600': a.rating === '미흡' || a.rating === '매우미흡'
                }" class="px-2 py-0.5 rounded-full text-xs font-semibold">{{ a.rating }}</span>
                <span :class="a.shared_with_parent ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'"
                  class="px-2 py-0.5 rounded-full text-xs font-medium">
                  학부모 {{ a.shared_with_parent ? '공개' : '비공개' }}
                </span>
              </div>
              <p class="text-sm text-gray-700">{{ a.content }}</p>
            </div>
            <p v-if="attitudes.length === 0" class="py-10 text-center text-gray-400 text-sm">수업태도 기록이 없습니다.</p>
          </div>
        </div>
      </div>

      <!-- ⑥ 출결 -->
      <div v-if="activeTab === 'attendances'">
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <div class="flex items-center justify-between mb-4">
            <span class="text-sm text-gray-500">{{ attendances.length }}건</span>
            <button v-if="isTeacher" @click="showAddAttendance = !showAddAttendance"
              class="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition">+ 기록 추가</button>
          </div>

          <div v-if="showAddAttendance" class="mb-5 p-4 bg-indigo-50 border border-indigo-100 rounded-xl space-y-3">
            <h4 class="font-semibold text-gray-800 text-sm">새 출결 기록</h4>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">날짜</label>
                <input type="date" v-model="newAttendance.date" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"/>
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">상태</label>
                <select v-model="newAttendance.status" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                  <option>출석</option><option>결석</option><option>지각</option><option>조퇴</option><option>결과</option>
                </select>
              </div>
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1">사유</label>
              <input v-model="newAttendance.reason" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"/>
            </div>
            <div class="flex gap-2 justify-end">
              <button @click="addAttendance" class="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition">저장</button>
              <button @click="showAddAttendance = false" class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 transition text-gray-600">취소</button>
            </div>
          </div>

          <table class="w-full text-sm">
            <thead>
              <tr class="bg-gray-50 border-y border-gray-200">
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">날짜</th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">상태</th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">사유</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="a in attendances" :key="a._id" class="hover:bg-slate-50">
                <td class="px-4 py-3 text-gray-700">{{ formatDate(a.date) }}</td>
                <td class="px-4 py-3">
                  <span :class="{
                    'bg-red-100 text-red-600': a.status === '결석',
                    'bg-amber-100 text-amber-700': a.status === '지각' || a.status === '조퇴',
                    'bg-emerald-100 text-emerald-700': a.status === '출석',
                    'bg-gray-100 text-gray-600': a.status === '결과',
                  }" class="px-2.5 py-0.5 rounded-full text-xs font-semibold">{{ a.status }}</span>
                </td>
                <td class="px-4 py-3 text-gray-500">{{ a.reason }}</td>
              </tr>
              <tr v-if="attendances.length === 0">
                <td colspan="3" class="px-4 py-10 text-center text-gray-400 text-sm">출결 기록이 없습니다.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- ⑦ 피드백 -->
      <div v-if="activeTab === 'feedbacks'" class="space-y-4">
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4 flex flex-wrap items-center gap-3 text-sm">
          <span class="text-xs font-semibold text-gray-500 uppercase">분류</span>
          <select v-model="feedbackFilter.category" @change="loadFeedbacks"
            class="px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
            <option value="">전체</option>
            <option v-for="c in feedbackCategories" :key="c" :value="c">{{ c }}</option>
          </select>
          <button @click="feedbackFilter.category = ''; loadFeedbacks()"
            class="px-3 py-1.5 text-xs text-gray-500 bg-gray-100 hover:bg-gray-200 rounded-lg transition">초기화</button>
        </div>

        <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <div class="flex items-center justify-between mb-4">
            <span class="text-sm text-gray-500">{{ feedbacks.length }}건</span>
            <button v-if="isTeacher" @click="showAddFeedback = !showAddFeedback"
              class="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition">
              + 피드백 추가
            </button>
          </div>

          <div v-if="showAddFeedback" class="mb-5 p-4 bg-indigo-50 border border-indigo-100 rounded-xl space-y-3">
            <h4 class="font-semibold text-gray-800 text-sm">새 피드백</h4>
            <div class="grid grid-cols-1 gap-3">
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">분류</label>
                <select v-model="newFeedback.category"
                  class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white">
                  <option v-for="c in feedbackCategories" :key="c" :value="c">{{ c }}</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">내용</label>
                <textarea v-model="newFeedback.content" rows="4"
                  class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white resize-none"></textarea>
              </div>
              <div class="flex items-center gap-6 text-sm">
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" v-model="newFeedback.shared_with_student" class="rounded accent-indigo-600"/>
                  <span class="text-gray-700">학생 공개</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" v-model="newFeedback.shared_with_parent" class="rounded accent-indigo-600"/>
                  <span class="text-gray-700">학부모 공개</span>
                </label>
              </div>
            </div>
            <div class="flex gap-2 justify-end pt-1">
              <button @click="addFeedback" class="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition">저장</button>
              <button @click="showAddFeedback = false" class="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 transition text-gray-600">취소</button>
            </div>
          </div>

          <div class="space-y-3">
            <div v-for="f in feedbacks" :key="f._id" class="p-4 border border-gray-100 rounded-xl hover:border-indigo-200 transition">
              <div class="flex items-center gap-2 mb-2 flex-wrap">
                <span class="px-2 py-0.5 bg-violet-100 text-violet-700 rounded-full text-xs font-medium">{{ f.category }}</span>
                <span :class="f.shared_with_student ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'"
                  class="px-2 py-0.5 rounded-full text-xs font-medium">학생 {{ f.shared_with_student ? '공개' : '비공개' }}</span>
                <span :class="f.shared_with_parent ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'"
                  class="px-2 py-0.5 rounded-full text-xs font-medium">학부모 {{ f.shared_with_parent ? '공개' : '비공개' }}</span>
                <span class="ml-auto text-xs text-gray-400">{{ formatDate(f.created_at) }}</span>
              </div>
              <p class="text-sm text-gray-700 whitespace-pre-line">{{ f.content }}</p>
            </div>
            <p v-if="feedbacks.length === 0" class="py-10 text-center text-gray-400 text-sm">피드백이 없습니다.</p>
          </div>
        </div>
      </div>

    </div>
    <AiChatbot />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import api from '../api/axios';
import { Chart, RadarController, RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend } from 'chart.js';
import NotificationBell from '../components/NotificationBell.vue';
import AiChatbot from '../components/AiChatbot.vue';
import { downloadGradesReport, downloadCounselingsReport, downloadFeedbacksReport, downloadFullReport } from '../utils/report.js';

Chart.register(RadarController, RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const isTeacher = computed(() => authStore.user?.role === 'teacher');

const tabs = [
  { key: 'grades', label: '성적 관리' },
  { key: 'counselings', label: '상담 내역' },
  { key: 'special-notes', label: '특기사항' },
  { key: 'behaviors', label: '행동특성' },
  { key: 'attitudes', label: '수업태도' },
  { key: 'attendances', label: '출결' },
  { key: 'feedbacks', label: '피드백' },
];
const activeTab = ref('grades');
const student = ref(null);

// ── 성적 ──
const currentYear = new Date().getFullYear();
const yearOptions = Array.from({ length: 5 }, (_, i) => currentYear - i);
const gradeYear = ref(currentYear);
const gradeSemester = ref(1);
const grades = ref([]);
const gradesEdit = ref([]);
const editingGrades = ref(false);

// ── 레이더 차트 ──
const radarCanvas = ref(null);
let radarChart = null;

function renderRadar() {
  if (!radarCanvas.value || gradesEdit.value.length === 0) return;
  const labels = gradesEdit.value.map(g => g.subject_name);
  const data = gradesEdit.value.map(g => Number(g.score));
  if (radarChart) radarChart.destroy();
  radarChart = new Chart(radarCanvas.value, {
    type: 'radar',
    data: {
      labels,
      datasets: [{
        label: '점수',
        data,
        backgroundColor: 'rgba(99,102,241,0.15)',
        borderColor: 'rgba(99,102,241,1)',
        pointBackgroundColor: 'rgba(99,102,241,1)',
        borderWidth: 2,
      }]
    },
    options: {
      scales: { r: { min: 0, max: 100, ticks: { stepSize: 20, font: { size: 11 } } } },
      plugins: { legend: { display: false } }
    }
  });
}

watch(gradesEdit, async () => { await nextTick(); renderRadar(); }, { deep: true });

const totalScore = computed(() => gradesEdit.value.reduce((s, g) => s + Number(g.score), 0));
const average = computed(() => gradesEdit.value.length ? (totalScore.value / gradesEdit.value.length).toFixed(1) : 0);

function calcGradeLevel(score) {
  const s = Number(score);
  if (s >= 90) return '1'; if (s >= 80) return '2'; if (s >= 70) return '3';
  if (s >= 60) return '4'; if (s >= 50) return '5'; if (s >= 40) return '6';
  if (s >= 30) return '7'; if (s >= 20) return '8'; return '9';
}

async function loadGrades() {
  const { data } = await api.get(`/api/students/${route.params.id}/grades`, {
    params: { semester: gradeSemester.value, year: gradeYear.value }
  });
  grades.value = data;
  gradesEdit.value = data.map(g => ({ subject_name: g.subject_name, score: g.score }));
}

function startEditGrades() {
  gradesEdit.value = grades.value.map(g => ({ subject_name: g.subject_name, score: g.score }));
  editingGrades.value = true;
}

function cancelGrades() {
  gradesEdit.value = grades.value.map(g => ({ subject_name: g.subject_name, score: g.score }));
  editingGrades.value = false;
}

async function saveGrades() {
  try {
    await api.put(`/api/students/${route.params.id}/grades`, {
      semester: gradeSemester.value, year: gradeYear.value, grades: gradesEdit.value,
    });
    await loadGrades();
    editingGrades.value = false;
  } catch (e) {
    alert('저장 실패: ' + (e.response?.data?.error || e.message));
  }
}

// ── 상담 ──
const counselings = ref([]);
const showAddCounseling = ref(false);
const newCounseling = ref({ counseling_date: '', main_content: '', next_plan: '', is_shared: false, shared_with_parent: false });
const counselingFilter = ref({ startDate: '', endDate: '' });

async function loadCounselings() {
  const { data } = await api.get(`/api/students/${route.params.id}/counselings`, {
    params: { startDate: counselingFilter.value.startDate || undefined, endDate: counselingFilter.value.endDate || undefined }
  });
  counselings.value = data;
}

async function addCounseling() {
  try {
    await api.post(`/api/students/${route.params.id}/counselings`, newCounseling.value);
    newCounseling.value = { counseling_date: '', main_content: '', next_plan: '', is_shared: false, shared_with_parent: false };
    showAddCounseling.value = false;
    await loadCounselings();
  } catch (e) {
    alert('저장 실패: ' + (e.response?.data?.error || e.message));
  }
}

// ── 특기사항 ──
const noteYear = ref(currentYear);
const noteSemester = ref(1);
const specialNotes = ref([]);
const notesEdit = ref([]);
const editingNotes = ref(false);

async function loadSpecialNotes() {
  const { data } = await api.get(`/api/students/${route.params.id}/special-notes`, {
    params: { semester: noteSemester.value, year: noteYear.value }
  });
  specialNotes.value = data;
  notesEdit.value = data.map(n => ({ category: n.category, content: n.content }));
}

function startEditNotes() {
  notesEdit.value = specialNotes.value.map(n => ({ category: n.category, content: n.content }));
  editingNotes.value = true;
}

function cancelNotes() {
  notesEdit.value = specialNotes.value.map(n => ({ category: n.category, content: n.content }));
  editingNotes.value = false;
}

async function saveSpecialNotes() {
  try {
    await api.put(`/api/students/${route.params.id}/special-notes`, {
      semester: noteSemester.value, year: noteYear.value, notes: notesEdit.value,
    });
    await loadSpecialNotes();
    editingNotes.value = false;
  } catch (e) {
    alert('저장 실패: ' + (e.response?.data?.error || e.message));
  }
}

// ── 행동특성 ──
const behaviors = ref([]);
const showAddBehavior = ref(false);
const newBehavior = ref({ date: '', category: '', content: '', shared_with_parent: false });
const behaviorFilter = ref({ startDate: '', endDate: '', category: '' });

async function loadBehaviors() {
  const { data } = await api.get(`/api/students/${route.params.id}/behaviors`, {
    params: {
      startDate: behaviorFilter.value.startDate || undefined,
      endDate: behaviorFilter.value.endDate || undefined,
      category: behaviorFilter.value.category || undefined,
    }
  });
  behaviors.value = data;
}

async function addBehavior() {
  try {
    await api.post(`/api/students/${route.params.id}/behaviors`, newBehavior.value);
    newBehavior.value = { date: '', category: '', content: '', shared_with_parent: false };
    showAddBehavior.value = false;
    await loadBehaviors();
  } catch (e) {
    alert('저장 실패: ' + (e.response?.data?.error || e.message));
  }
}

// ── 수업태도 ──
const attitudes = ref([]);
const showAddAttitude = ref(false);
const newAttitude = ref({ date: '', subject_name: '', rating: '보통', content: '', shared_with_parent: false });
const attitudeFilter = ref({ startDate: '', endDate: '', subject_name: '' });

async function loadAttitudes() {
  const { data } = await api.get(`/api/students/${route.params.id}/attitudes`, {
    params: {
      startDate: attitudeFilter.value.startDate || undefined,
      endDate: attitudeFilter.value.endDate || undefined,
      subject_name: attitudeFilter.value.subject_name || undefined,
    }
  });
  attitudes.value = data;
}

async function addAttitude() {
  try {
    await api.post(`/api/students/${route.params.id}/attitudes`, newAttitude.value);
    newAttitude.value = { date: '', subject_name: '', rating: '보통', content: '', shared_with_parent: false };
    showAddAttitude.value = false;
    await loadAttitudes();
  } catch (e) {
    alert('저장 실패: ' + (e.response?.data?.error || e.message));
  }
}

// ── 출결 ──
const attendances = ref([]);
const showAddAttendance = ref(false);
const newAttendance = ref({ date: '', status: '결석', reason: '' });

async function loadAttendances() {
  const { data } = await api.get(`/api/students/${route.params.id}/attendances`);
  attendances.value = data;
}

async function addAttendance() {
  try {
    await api.post(`/api/students/${route.params.id}/attendances`, newAttendance.value);
    newAttendance.value = { date: '', status: '결석', reason: '' };
    showAddAttendance.value = false;
    await loadAttendances();
  } catch (e) {
    alert('저장 실패: ' + (e.response?.data?.error || e.message));
  }
}

// ── 보고서 ──
const reportMenuOpen = ref(false);
const reportMenuRef = ref(null);

function exportGrades() {
  reportMenuOpen.value = false;
  downloadGradesReport(student.value, grades.value);
}
function exportCounselings() {
  reportMenuOpen.value = false;
  downloadCounselingsReport(student.value, counselings.value);
}
function exportFeedbacks() {
  reportMenuOpen.value = false;
  downloadFeedbacksReport(student.value, feedbacks.value);
}
function exportFull() {
  reportMenuOpen.value = false;
  downloadFullReport(student.value, {
    grades: grades.value,
    counselings: counselings.value,
    feedbacks: feedbacks.value,
    attendances: attendances.value,
  });
}
function printPDF() {
  reportMenuOpen.value = false;
  window.print();
}

function handleReportClickOutside(e) {
  if (reportMenuRef.value && !reportMenuRef.value.contains(e.target)) reportMenuOpen.value = false;
}

// ── 피드백 ──
const feedbackCategories = ['성적', '행동', '출결', '태도', '기타'];
const feedbacks = ref([]);
const showAddFeedback = ref(false);
const newFeedback = ref({ category: '성적', content: '', shared_with_parent: false, shared_with_student: false });
const feedbackFilter = ref({ category: '' });

async function loadFeedbacks() {
  const params = {};
  if (feedbackFilter.value.category) params.category = feedbackFilter.value.category;
  const { data } = await api.get(`/api/students/${route.params.id}/feedbacks`, { params });
  feedbacks.value = data;
}

async function addFeedback() {
  try {
    await api.post(`/api/students/${route.params.id}/feedbacks`, newFeedback.value);
    newFeedback.value = { category: '성적', content: '', shared_with_parent: false, shared_with_student: false };
    showAddFeedback.value = false;
    await loadFeedbacks();
  } catch (e) {
    alert('저장 실패: ' + (e.response?.data?.error || e.message));
  }
}

// ── 유틸 ──
function formatDate(d) { return d ? new Date(d).toLocaleDateString('ko-KR') : '-'; }

function resetFilter(filterRef, loadFn) {
  Object.keys(filterRef).forEach(k => { filterRef[k] = ''; });
  loadFn();
}

onMounted(async () => {
  const id = route.params.id;
  const { data } = await api.get(`/api/students/${id}`);
  student.value = data;
  await Promise.all([loadGrades(), loadCounselings(), loadSpecialNotes(), loadBehaviors(), loadAttitudes(), loadAttendances(), loadFeedbacks()]);
  document.addEventListener('click', handleReportClickOutside);
});

onUnmounted(() => {
  document.removeEventListener('click', handleReportClickOutside);
});
</script>

<style>
@media print {
  /* 헤더·탭·버튼 숨기기 */
  header, .sticky { display: none !important; }
  button { display: none !important; }
  /* 여백·배경 제거 */
  body, .min-h-screen { background: white !important; }
  .max-w-5xl { max-width: 100% !important; padding: 0 !important; }
  /* 탭 숨기기 (현재 탭 내용만 출력) */
  .flex.gap-1.bg-white.border { display: none !important; }
  /* 카드 테두리 유지 */
  .shadow-sm { box-shadow: none !important; }
  /* 페이지 여백 */
  @page { margin: 20mm; }
}
</style>
