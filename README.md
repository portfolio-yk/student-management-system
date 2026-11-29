# 학생 관리 시스템

교사와 학부모를 위한 학생 관리 웹 애플리케이션입니다.  
성적, 출결, 상담, 행동특성, 피드백을 통합 관리하고, Vector DB 기반 AI 챗봇으로 자연어 질의를 지원합니다.

---

## 기술 스택

| 구분 | 기술 |
|------|------|
| Frontend | Vue 3, Tailwind CSS, Vite |
| Backend | Node.js, Express |
| DB | PostgreSQL 16 (운영 DB / 분석 DB), Qdrant (Vector DB), Redis |
| 메시지 큐 | Apache Kafka |
| AI | Gemini API (생성, 임베딩) |
| 인프라 | Docker, Docker Compose |
| CI / 정적분석 | GitHub Actions, SonarCloud |
| 부하 테스트 | k6, Python (psycopg2) |

---

## 아키텍처

![아키텍처](./doc/images/아키텍처.png)

코드를 GitHub에 push하면 GitHub Actions가 빌드 검증과 SonarCloud 정적 분석을 자동 실행합니다.  
서비스는 Docker Compose로 컨테이너화되어 있으며, 프론트엔드와 백엔드가 분리된 구조입니다.

---

## 페이지 구성

![페이지 구성](./doc/images/페이지%20구성.png)

- 회원 승인 / 권한 관리 (관리자)
- 로그인
- 대시보드
- 학생 목록
- 학생 상세 — 성적, 특기사항, 상담 조회 및 수정
- 상담 목록

---

## 운영 DB / 분석 DB 분리

![분석DB 분리](./doc/images/분석DB분리.png)

성적, 상담 등 실시간 데이터는 운영 DB(`student_management`)에 저장합니다.  
대시보드와 AI 챗봇이 사용하는 집계 데이터는 분석 DB(`student_analytics`)에 별도로 관리합니다.  
두 DB 모두 PostgreSQL이며 스키마는 [backend/db/init/01_schema.sql](backend/db/init/01_schema.sql)에 있습니다.

운영 쿼리와 분석 쿼리가 같은 DB를 공유하면 서로 부하를 주기 때문에 분리했습니다.

**분석 DB 테이블** (조회 조건 컬럼은 정규화, 나머지 집계 결과는 `doc` JSONB 컬럼)
- `student_summaries` — 학생별 평균, 출결, 위험도
- `class_summaries` — 반 전체 통계, 관찰 필요 학생
- `subject_summaries` — 과목별 등급 분포
- `grade_trends` — 학생별 성적 추이

---

## Kafka 기반 분석 DB 실시간 동기화

![Kafka](./doc/images/Kafka.png)

데이터가 변경될 때마다 분석 DB를 동기적으로 업데이트하면 API 응답이 느려집니다.  
Kafka를 도입해 운영 DB 저장 후 즉시 응답하고, 분석 DB 업데이트는 Consumer가 비동기로 처리합니다.

- **Producer** (`server.js`) — 성적, 출결, 상담, 피드백, 행동, 태도, 특기사항 7개 토픽 발행
- **Consumer** (`kafkaConsumer.js`) — 해당 학생·반 데이터만 증분 업데이트 (집계 로직은 `analyticsService.js`)

Kafka 연결이 끊어져도 API는 정상 동작합니다.

---

## Vector DB 기반 AI 챗봇

![챗봇](./doc/images/챗봇.png)

교사가 자연어로 질문하면 Gemini가 의도를 분류한 뒤 데이터를 조회해 답변을 생성합니다.

| 의도 | 처리 방식 |
|------|-----------|
| 성적·출결 관련 | 분석 DB 집계 쿼리 |
| 상담·피드백 관련 | Qdrant 벡터 검색 |

상담 데이터는 Gemini 임베딩 모델로 벡터화해서 Qdrant에 저장합니다.  
키워드가 일치하지 않아도 의미가 유사한 상담 기록을 찾을 수 있습니다.  
Gemini API 503 오류 시 자동 재시도 로직이 적용되어 있습니다.

---

## ERD

![ERD](./doc/images/erd.png)

---

## 성적 조회 인덱스 튜닝 (PostgreSQL + k6)

### 테스트 데이터

[perf/seed_perf.py](perf/seed_perf.py)로 학생 2,500명, 강의 100개, 성적 10만 건을 적재했습니다.

- 성적 데이터는 학생 한 명당 8학기(2022~2025년 × 1·2학기), 학기마다 5과목씩 수강한 것으로 만들었습니다.
- psycopg2 `execute_values`로 1,000건씩 배치 INSERT 했습니다.
- 랜덤 시드(`SEED = 42`)를 고정해 개선 전과 후에 같은 데이터로 비교했습니다.
- 적재 후에는 `ANALYZE`로 통계를 갱신했습니다.

### 테스트 환경

| 항목 | 설정 |
|------|------|
| DB | PostgreSQL 16, Docker 컨테이너 (`cpus: 2`, CPU 2코어 제한) |
| API 서버 | Node.js + Express 단일 프로세스, `pg` 커넥션 풀 기본값(max 10) |
| 부하 도구 | k6 ([k6/mixed_load.js](k6/mixed_load.js)) |

**부하 시나리오**
- 학생 목록 · 학생 상세 · 성적 조회 · 강의 목록 API를 **3 : 3 : 3 : 1** 비율로 섞었습니다.
- 요청 사이에 0.5~1.5초 대기 시간을 두었습니다.
- 가상 사용자는 30초 워밍업 동안 300명까지 늘리고, 300명으로 3분간 유지했습니다.
- API별로 태그(`api=...`)를 붙여 p95 응답시간을 따로 집계했습니다.

### 원인: Seq Scan

성적 조회는 학생 ID와 학기로 검색하고 과목 순으로 정렬하는 쿼리입니다.

```sql
SELECT g.id, g.course_id, (SELECT c.name FROM courses c WHERE c.id = g.course_id) AS subject_name,
       g.score, g.grade_level, g.semester, g.input_date
  FROM grades g
 WHERE g.student_id = $1 AND g.semester = $2
 ORDER BY g.semester, g.course_id;
```

`EXPLAIN ANALYZE`([perf/explain.sql](perf/explain.sql))로 확인해 보니, 결과는 5건인데 **Seq Scan으로 10만 건을 모두 읽고 99,995건을 버린 뒤 Sort** 하고 있었습니다.

```
Sort  (actual time=4.609..4.610 rows=5)
  Sort Key: g.course_id
  ->  Seq Scan on grades g  (actual time=2.395..4.599 rows=5)
        Filter: ((student_id = 1234) AND (semester = 20241))
        Rows Removed by Filter: 99995
Execution Time: 4.665 ms
```

### 해결: 복합 인덱스 (student_id, semester, course_id)

검색 조건(`student_id`, `semester`) 뒤에 정렬 키(`course_id`)를 두는 순서로 복합 인덱스를 만들었습니다.
([backend/db/init/02_grades_index.sql](backend/db/init/02_grades_index.sql))

```sql
CREATE INDEX idx_grades_student_semester_course ON grades (student_id, semester, course_id);
```

실행계획이 Index Scan으로 바뀌었고, 인덱스 순서가 곧 정렬 순서여서 **Sort 단계가 사라졌습니다.**
강의명은 JOIN 대신 스칼라 서브쿼리(courses PK 조회)로 가져와 인덱스 순서를 유지했습니다.
JOIN으로 쓰면 Hash Join 뒤에 Sort가 다시 붙습니다.

```
Index Scan using idx_grades_student_semester_course on grades g  (actual time=0.026..0.045 rows=5)
  Index Cond: ((student_id = 1234) AND (semester = 20241))
Execution Time: 0.079 ms
```

### 결과

**단독 실행 (EXPLAIN ANALYZE, 3~5회 측정)**

| | 실행계획 | 실행 시간 |
|---|---|---|
| 개선 전 | Seq Scan + Sort (99,995건 버림) | 약 4.7ms |
| 개선 후 | Index Scan (Sort 없음) | 약 0.08ms |

**부하 테스트 p95 (300 VU, 약 277 req/s, 실패율 0%)** — [k6/results/](k6/results/)

| API | 개선 전 | 개선 후 |
|-----|--------:|--------:|
| 성적 조회 | 8.0ms | 3.8ms |
| 학생 목록 | 3.4ms | 5.5ms |
| 학생 상세 | 2.7ms | 4.0ms |
| 강의 목록 | 2.8ms | 3.8ms |

성적 조회의 p95는 8.0ms에서 3.8ms로 줄었습니다.

이 환경에서는 개선 전에도 DB가 포화되지 않았습니다.
쿼리 하나가 약 4.7ms이므로 2코어로 초당 약 420건을 처리할 수 있습니다. 반면 가상 사용자 300명이 만드는 성적 조회 요청은 초당 약 83건(전체 277 req/s × 30%)이었습니다.
그래서 커넥션 풀(10개) 대기도 생기지 않았고, 다른 API의 응답시간도 늘어나지 않았습니다.
다른 API는 인덱스와 관계가 없고 차이도 1~2ms라서 실행 간 편차로 판단했습니다. (반복 측정은 하지 않았습니다.)

### 재현 방법

```bash
docker compose up -d postgres                      # CPU 2코어 제한, db/init/*.sql 자동 적용
python3 -m venv perf/.venv && perf/.venv/bin/pip install -r perf/requirements.txt

# 개선 전
perf/.venv/bin/python perf/seed_perf.py --no-index
(cd backend && node server.js) &
k6 run -e RESULT=before k6/mixed_load.js

# 개선 후
perf/.venv/bin/python perf/seed_perf.py            # 같은 시드로 재적재 + 인덱스 생성
k6 run -e RESULT=after k6/mixed_load.js

# 실행계획
docker compose exec -T postgres psql -U postgres -d student_management < perf/explain.sql
```

---

## 로컬 실행

```bash
docker compose up -d postgres qdrant kafka   # 스키마·기본 계정은 backend/db/init/*.sql 로 자동 생성
cd backend
npm install
node seed.js              # 데모 학생 6명 (비밀번호: password123)
node analytics_build.js   # 분석 DB 구축
node server.js
```

기본 계정: `admin`(관리자), `teacher_kim`, `teacher_park`(교사) / 비밀번호 `password123`

