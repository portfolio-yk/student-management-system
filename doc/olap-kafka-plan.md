# OLAP + Kafka 구현 계획서

## 1. 개요

운영 DB와 분석 DB를 분리하여, Kafka를 통한 이벤트 기반으로 분석 데이터를 갱신한다.  
교사가 성적·피드백·상담 등을 입력하면 Kafka에 이벤트가 발행되고, Analytics Consumer가 이를 수신하여 분석용 컬렉션을 집계·갱신한다.

---

## 2. 전체 아키텍처

```
[Vue Frontend]
      ↓ API 요청
[Express Backend]
      ↓ 저장          ↓ 이벤트 발행
[MongoDB 운영 DB]   [Kafka]
  grades               │
  counselings          │ 구독
  feedbacks            ↓
  attendances   [Analytics Consumer (Node.js)]
                   ↓ 집계 후 저장      ↓ 텍스트 임베딩 생성
             [MongoDB 분석 DB]      [Qdrant Vector DB]
               analytics_student_summary   상담 내용 벡터
               analytics_subject_summary   피드백 내용 벡터
               analytics_class_summary     학생 요약 벡터
                        ↓                       ↓
                [대시보드 API]         [AI 챗봇 RAG API]
                        ↓                       ↓
                   [Vue Frontend - 분석 대시보드 / 챗봇]
```

---

## 3. Kafka 이벤트 목록

| Topic | 발행 시점 | Payload |
|-------|----------|---------|
| `grade.updated` | 성적 저장 (PUT /grades) | student_id, year, semester, scores[] |
| `feedback.added` | 피드백 추가 (POST /feedbacks) | student_id, category, content |
| `counseling.added` | 상담 추가 (POST /counselings) | student_id, counseling_date |
| `attendance.added` | 출결 추가 (POST /attendances) | student_id, date, status |

---

## 4. 분석용 컬렉션 설계

### analytics_student_summary
학생별 학습 현황 요약. 이벤트 수신 시마다 갱신.

| 필드 | 설명 |
|------|------|
| student_id | 학생 ObjectId |
| name | 학생 이름 |
| grade_year, class_num | 학년/반 |
| avg_score | 전과목 평균 점수 |
| attendance_rate | 출석률 (%) |
| feedback_count | 피드백 총 건수 |
| counseling_count | 상담 총 건수 |
| subject_scores | 과목별 최근 점수 배열 |
| updated_at | 마지막 갱신 시각 |

### analytics_subject_summary
과목별 반 전체 통계. grade.updated 이벤트 시 갱신.

| 필드 | 설명 |
|------|------|
| subject_name | 과목명 |
| grade_year, class_num | 학년/반 |
| avg_score | 반 평균 |
| max_score / min_score | 최고/최저 점수 |
| student_count | 응시 학생 수 |
| updated_at | 마지막 갱신 시각 |

### analytics_class_summary
반 전체 종합 현황. 여러 이벤트에 의해 갱신.

| 필드 | 설명 |
|------|------|
| grade_year, class_num | 학년/반 |
| overall_avg | 전과목 반 평균 |
| attendance_rate | 반 평균 출석률 |
| total_counselings | 상담 총 건수 |
| total_feedbacks | 피드백 총 건수 |
| updated_at | 마지막 갱신 시각 |

---

## 5. 추가될 컴포넌트

### 5-1. Analytics Consumer (신규 서비스)
- **역할**: Kafka 메시지를 구독하고, 분석 컬렉션을 집계·갱신
- **언어**: Node.js (kafkajs 라이브러리)
- **Docker**: 별도 컨테이너로 분리

### 5-2. 분석 대시보드 (신규 Vue 페이지)
- **경로**: `/analytics`
- **내용**:
  - 학생별 학습 현황 카드 (평균 점수, 출석률, 피드백 수)
  - 과목별 반 평균 막대 차트
  - 반 전체 출석률 추이

### 5-3. AI 챗봇 (선택 사항)
- **위치**: 대시보드 우측 하단 플로팅 버튼
- **동작**: analytics 컬렉션 데이터를 컨텍스트로 Claude API에 전달
- **예시 질문**:
  - "이수빈 학생 학습 현황 요약해줘"
  - "수학 성적이 가장 부진한 학생은?"
  - "이번 학기 출결이 나쁜 학생 목록 알려줘"

---

## 9. Vector DB 적용 계획 (Qdrant)

### 9-1. 도입 목적

AI 챗봇이 모든 학생 데이터를 Claude에 통째로 넘기면 학생 수가 늘수록 컨텍스트가 커져 비효율적이다.  
Vector DB를 통해 질문과 의미적으로 유사한 데이터만 골라서 Claude에 전달하는 **RAG(Retrieval-Augmented Generation)** 구조를 적용한다.

### 9-2. 임베딩 대상

| 컬렉션 | 임베딩할 내용 | Qdrant 컬렉션명 |
|--------|-------------|----------------|
| counselings | main_content (상담 주요 내용) | `counseling_vectors` |
| feedbacks | content (피드백 내용) | `feedback_vectors` |
| analytics_student_summary | 학생 요약 텍스트 (자동 생성) | `student_summary_vectors` |

### 9-3. 임베딩 생성 시점

Kafka Consumer가 이벤트를 처리할 때 함께 생성:

```
counseling.added 이벤트 수신
  ↓
MongoDB 분석 컬렉션 갱신 (기존)
  ↓
상담 내용 텍스트 → Claude Embeddings API 호출
  ↓
벡터 → Qdrant에 저장 (counseling_vectors)
```

### 9-4. RAG 챗봇 동작 흐름

```
1. 교사가 챗봇에 질문 입력
   "최근 가정 문제로 힘들어하는 학생 상담 사례 찾아줘"

2. 질문 텍스트를 벡터로 변환 (embedding)

3. Qdrant에서 유사도 높은 상담 기록 Top 5 검색

4. 검색된 상담 기록 + 관련 학생 analytics 데이터를 컨텍스트로 구성

5. Claude API에 전달 → 자연어 답변 생성

6. 챗봇 UI에 응답 표시
```

### 9-5. 유사 상담 사례 추천 기능

챗봇 외에도, 교사가 새 상담을 작성할 때 유사한 과거 상담 사례를 자동으로 추천한다.

```
교사가 상담 내용 입력 중
  ↓
입력 텍스트 → Qdrant 유사도 검색
  ↓
"유사 상담 사례" 사이드패널에 표시
  → "가정환경 변화로 인한 정서 불안 (2025.03, 이수빈)"
  → "부모 갈등으로 인한 집중력 저하 (2025.06, 최준혁)"
```

### 9-6. Docker Compose 추가

| 컨테이너 | 이미지 | 역할 |
|---------|-------|------|
| `qdrant` | `qdrant/qdrant` | Vector DB 브로커 |

### 9-7. 추가 API 엔드포인트

| 엔드포인트 | 설명 |
|-----------|------|
| `POST /api/chat` | 챗봇 질문 처리 (RAG → Claude API) |
| `GET /api/counselings/:id/similar` | 유사 상담 사례 검색 |

### 9-8. 최종 컨테이너 구성

| 컨테이너 | 역할 |
|---------|------|
| `mongodb` | 운영 DB + 분석 DB (컬렉션 분리) |
| `backend` | Express API 서버 + Kafka Producer |
| `frontend` | Vue3 앱 (nginx) |
| `kafka` | 이벤트 메시지 브로커 (KRaft) |
| `analytics-consumer` | Kafka 구독 + MongoDB 집계 + Qdrant 임베딩 적재 |
| `qdrant` | Vector DB |

---

## 6. Docker Compose 변경 사항

기존 3개 컨테이너에 아래 추가 (Vector DB 포함):

| 컨테이너 | 역할 |
|---------|------|
| `kafka` | Kafka 브로커 (KRaft 모드, Zookeeper 없이) |
| `analytics-consumer` | Kafka 구독 + 분석 DB 집계 + Qdrant 임베딩 적재 |
| `qdrant` | Vector DB (유사도 검색) |

---

## 7. Backend 변경 사항

기존 API 엔드포인트에 **Kafka Producer 발행 코드 추가**:

- `PUT /api/students/:id/grades` → `grade.updated` 발행
- `POST /api/students/:id/feedbacks` → `feedback.added` 발행
- `POST /api/students/:id/counselings` → `counseling.added` 발행
- `POST /api/students/:id/attendances` → `attendance.added` 발행

분석 데이터 조회용 API 추가:

- `GET /api/analytics/students` — 전체 학생 요약 목록
- `GET /api/analytics/students/:id` — 학생 개별 요약
- `GET /api/analytics/subjects` — 과목별 반 통계
- `GET /api/analytics/class` — 반 전체 현황

---

## 8. 구현 순서

1. docker-compose에 Kafka + Qdrant 컨테이너 추가
2. Backend에 kafkajs Producer 연결 및 이벤트 발행 코드 추가
3. Analytics Consumer 서비스 작성 (Kafka 구독 + MongoDB 집계)
4. Analytics Consumer에 Qdrant 임베딩 적재 연결
5. 분석 API 엔드포인트 추가
6. 분석 대시보드 Vue 페이지 구현
7. (선택) AI 챗봇 RAG 구현 (Qdrant 검색 → Claude API)
8. (선택) 유사 상담 사례 추천 기능 구현
