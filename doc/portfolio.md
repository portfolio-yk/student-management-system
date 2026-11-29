# 학생 관리 시스템 - 포트폴리오

## 프로젝트 개요

학교 교사가 학생의 성적, 출결, 상담, 피드백을 관리하는 웹 시스템.  
Vue3 + Express + MongoDB 기반으로 구축하고, 분석 DB / Vector DB / Redis를 추가하여 AI 챗봇과 성능 최적화를 구현.

---

## 기술 스택

| 분류 | 기술 |
|------|------|
| Frontend | Vue3, Vite, TailwindCSS, Chart.js |
| Backend | Node.js, Express |
| 운영 DB | MongoDB (student_management) |
| 분석 DB | MongoDB (student_analytics) |
| Vector DB | Qdrant |
| Cache | Redis |
| AI | Gemini 2.5 Flash (응답 생성), Gemini Embedding (임베딩) |
| 부하 테스트 | k6 |

---

## 문제 해결 1 — AI 챗봇 정확도

### 문제

단순 벡터 검색만으로 챗봇을 구현했을 때, 다음과 같은 쿼리에서 틀린 답변이 나왔다.

```
"수학 성적이 가장 높은 학생은?"
→ 벡터 유사도 검색으로 "수학" 관련 문서 4개 반환
→ 실제 1등 학생이 그 4개 안에 없으면 틀린 답변
```

벡터 검색은 **의미 유사도**를 찾는 것이지 **정렬·계산**을 하지 않기 때문.

### 원인 분석

| 쿼리 유형 | 벡터 검색 | 결과 |
|-----------|---------|------|
| "가정 문제 상담 사례" | 적합 | 정확 |
| "수학 성적 가장 높은 학생" | 부적합 | 부정확 |
| "결석 3회 이상 학생" | 부적합 | 부정확 |

순위·비교·필터 쿼리는 벡터 검색으로 처리할 수 없다.

### 해결

**의도 분류(Intent Classification) + 라우팅** 구조 도입.

```
질문 입력
  → Gemini로 의도 분류
  → 의도에 맞는 데이터 소스 선택
  → 답변 생성
```

| 의도 | 처리 방식 | 예시 질문 |
|------|-----------|-----------|
| RANKING | analytics DB 정렬 쿼리 | "수학 성적 가장 높은 학생" |
| FILTER | analytics DB 조건 필터 | "결석 많은 학생 목록" |
| STUDENT_DETAIL | analytics DB 직접 조회 | "이수빈 학생 현황" |
| TREND | grade_trends 필터 | "성적 오른 학생" |
| CLASS_OVERVIEW | class_summaries 조회 | "2학년 3반 전체 현황" |
| COUNSELING_SEARCH | Qdrant 벡터 검색 | "가정 문제 상담 사례" |
| GENERAL | Qdrant 벡터 검색 | 기타 |

### Vector DB 사용 기준

숫자 데이터(성적, 출결, 위험도)는 임베딩하지 않고 analytics DB에서 직접 쿼리.  
텍스트 데이터(상담 내용, 피드백 내용)만 Gemini로 임베딩하여 Qdrant에 저장.

```
Qdrant 저장 대상:
  counseling_vectors  ← 상담 main_content 텍스트
  feedback_vectors    ← 피드백 content 텍스트

analytics DB 직접 쿼리:
  student_summaries   ← 성적, 출결, 위험도
  grade_trends        ← 과목별 성적 추이
  class_summaries     ← 반 전체 통계
```

---

## 문제 해결 2 — 알림 API 성능 병목

### 문제

교사 브라우저가 30초마다 알림을 polling하는 구조에서, 100명이 동시 접속 시 서버가 응답 불가 상태가 됨.

### 측정 (k6 부하 테스트 - Redis 미적용)

| 지표 | 값 |
|------|-----|
| 평균 응답시간 | **30,420ms** |
| p(95) | **39,140ms** |
| 초당 처리량 | 1.73 req/s |
| threshold | ❌ 실패 (기준: p95 < 500ms) |

### 원인 분석

알림 조회 시 학생 정보를 가져오기 위해 `$lookup` 집계를 사용하는데,  
5000건 알림 데이터를 100명이 동시에 집계 조회하면서 MongoDB에 과부하.

```
GET /api/notifications 요청 시:
  notifications 컬렉션 (5000건)
  → students 컬렉션 $lookup
  → users 컬렉션 $lookup
  → 집계 처리
  → 100명이 동시에 → DB 병목
```

### 해결 — Redis 캐시 도입

```
첫 번째 요청:
  Redis 캐시 확인 → miss
  → MongoDB 집계 쿼리
  → 결과를 Redis에 30초 저장
  → 응답 반환

이후 요청 (30초 이내):
  Redis 캐시 확인 → hit
  → MongoDB 쿼리 없이 즉시 반환
```

캐시 무효화 조건:
- 새 알림 생성 시 → 해당 사용자 캐시 즉시 삭제
- 알림 읽음 처리 시 → 해당 사용자 캐시 즉시 삭제

### 측정 결과 비교 (k6 부하 테스트)

| 지표 | Redis 미적용 | Redis 적용 | 개선율 |
|------|------------|-----------|--------|
| 평균 응답시간 | 30,420ms | **4.47ms** | **6,800배** |
| p(95) | 39,140ms | **10.64ms** | **3,679배** |
| 초당 처리량 | 1.73 req/s | **15.11 req/s** | **9배** |
| threshold | ❌ 실패 | ✅ 통과 | |

---

## 문제 해결 3 — 분석 DB 설계

### 문제

교사가 학생 현황을 파악하려면 여러 컬렉션을 매번 집계해야 했다.

```
학생 1명의 현황 파악 시:
  grades 컬렉션 집계 → 평균, 과목별 점수
  attendances 집계 → 결석/지각 카운트
  counselings 집계 → 상담 건수
  feedbacks 집계 → 피드백 건수
  → 매 요청마다 반복 집계
```

### 해결 — 분석 DB 분리

운영 DB에서 집계한 결과를 별도 DB(student_analytics)에 저장.

```
analytics_build.js 실행 시:
  운영 DB 7개 컬렉션 읽기
  → 집계 계산
  → student_analytics DB에 저장
```

| 컬렉션 | 내용 |
|--------|------|
| student_summaries | 학생별 평균, 출결, 위험도 점수 |
| subject_summaries | 과목별 반 평균, 표준편차, 기초학력 미달률 |
| class_summaries | 반 전체 현황, 관찰 필요 학생 목록 |
| grade_trends | 학생별 과목 성적 추이 (향상/유지/하락) |

### 위험도(Risk Score) 산정 기준

```
최근 평균 < 65점  → +2점
결석 3회 이상    → +2점
결석 1회 이상    → +1점
지각 3회 이상    → +1점

5점 이상 → high
3점 이상 → medium
그 이하  → low
```

---

## 시스템 아키텍처

```
[Vue3 Frontend]
      ↓
[Express Backend :3000]
      ↓               ↓               ↓
[MongoDB]          [Redis]          [Qdrant]
 운영DB / 분석DB    알림 캐시         벡터 DB
                                    (상담/피드백 텍스트)
      ↓
[Gemini API]
 임베딩 + 응답 생성
```

---

## 실행 명령어

```bash
npm run dev        # 서버 실행
npm run seed       # 더미 데이터 삽입
npm run analytics  # 분석 DB 재구축
npm run vectorize  # Qdrant 벡터 재적재

k6 run k6/login.js           # 로그인 부하 테스트
k6 run k6/grades.js          # 성적 조회 부하 테스트
k6 run k6/notifications.js   # 알림 폴링 부하 테스트
```
