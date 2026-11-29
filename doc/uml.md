# UML 시퀀스 다이어그램

---

## 1. JWT 인증 (로그인 / 토큰 갱신)

```mermaid
sequenceDiagram
    actor 사용자
    participant Frontend
    participant Backend
    participant MongoDB

    사용자->>Frontend: 아이디/비밀번호 입력
    Frontend->>Backend: POST /api/login
    Backend->>MongoDB: users 컬렉션에서 login_id 조회
    MongoDB-->>Backend: user 문서 반환
    Backend->>Backend: bcrypt로 비밀번호 검증
    alt 인증 실패
        Backend-->>Frontend: 401 아이디/비밀번호 오류
        Frontend-->>사용자: 오류 메시지 표시
    else 인증 성공
        Backend->>Backend: accessToken(15m) + refreshToken(7d) 생성
        Backend->>MongoDB: refresh_tokens 컬렉션에 refreshToken 저장
        Backend-->>Frontend: accessToken, refreshToken, role, name 반환
        Frontend->>Frontend: localStorage에 토큰 저장
        Frontend-->>사용자: 메인 대시보드로 이동
    end

    Note over Frontend,Backend: 이후 모든 API 요청 시 accessToken 헤더 첨부

    Frontend->>Backend: API 요청 (Authorization: Bearer accessToken)
    Backend->>Backend: accessToken 검증
    alt accessToken 만료 (401)
        Frontend->>Backend: POST /api/auth/refresh (refreshToken)
        Backend->>MongoDB: refresh_tokens에서 토큰 존재 확인
        Backend->>Backend: 새 accessToken + refreshToken 생성
        Backend->>MongoDB: 기존 refreshToken 삭제 후 새 토큰 저장
        Backend-->>Frontend: 새 accessToken, refreshToken 반환
        Frontend->>Frontend: localStorage 토큰 갱신
        Frontend->>Backend: 원래 요청 재시도
    end
```

---

## 2. 성적 관리 (조회 / 수정 / 저장)

```mermaid
sequenceDiagram
    actor 교사
    participant Frontend
    participant Backend
    participant MongoDB

    교사->>Frontend: 학생 상세 페이지 진입 (성적 탭)
    Frontend->>Backend: GET /api/students/:id/grades?year=2025&semester=1
    Backend->>Backend: authMiddleware - accessToken 검증
    Backend->>Backend: canAccess(role, 'grades', 'read') 권한 확인
    Backend->>MongoDB: grades 컬렉션 조회 (student_id, year, semester 필터)
    MongoDB-->>Backend: 성적 목록 반환
    Backend-->>Frontend: 성적 데이터 반환
    Frontend->>Frontend: 레이더 차트 렌더링 + 총점/평균 계산

    교사->>Frontend: 수정하기 버튼 클릭
    Frontend->>Frontend: editingGrades = true (인라인 편집 모드)
    교사->>Frontend: 과목명/점수 수정, 과목 추가/삭제
    교사->>Frontend: 저장 버튼 클릭
    Frontend->>Backend: PUT /api/students/:id/grades {semester, year, grades[]}
    Backend->>Backend: canAccess(role, 'grades', 'create') 권한 확인
    Backend->>MongoDB: teachers 컬렉션에서 teacher_id 조회
    Backend->>Backend: 점수별 등급 계산 (calcGradeLevel), 총점/평균 계산
    Backend->>MongoDB: 기존 성적 deleteMany (같은 student+year+semester)
    Backend->>MongoDB: 새 성적 insertMany
    MongoDB-->>Backend: 저장 완료
    Backend-->>Frontend: {success: true}
    Frontend->>Backend: GET /api/students/:id/grades (재조회)
    Frontend->>Frontend: 차트 및 테이블 업데이트
    Frontend-->>교사: 저장된 성적 표시
```

---

## 3. 상담 내역 관리 (권한별 조회 / 추가)

```mermaid
sequenceDiagram
    actor 사용자
    participant Frontend
    participant Backend
    participant MongoDB

    사용자->>Frontend: 상담 내역 탭 진입
    Frontend->>Backend: GET /api/students/:id/counselings
    Backend->>Backend: authMiddleware - role 확인

    alt role = teacher (담임)
        Backend->>MongoDB: teachers에서 담임 반(grade_year, class_num) 확인
        Backend->>MongoDB: 해당 학생이 담임 반인지 확인
        Note right of Backend: 담임 반 → 전체 상담 조회
        MongoDB-->>Backend: 모든 상담 반환
    else role = teacher (비담임)
        Note right of Backend: 다른 반 → is_shared=true 만 조회
        MongoDB-->>Backend: 공유된 상담만 반환
    else role = parent
        Note right of Backend: 학부모 → shared_with_parent=true 만 조회
        MongoDB-->>Backend: 학부모 공개 상담만 반환
    end

    Backend-->>Frontend: 상담 목록 반환
    Frontend-->>사용자: 상담 내역 표시

    opt 교사인 경우 - 상담 추가
        사용자->>Frontend: + 상담 추가 버튼 클릭
        사용자->>Frontend: 날짜/내용/계획 입력, 교사공유·학부모공개 체크
        사용자->>Frontend: 저장 클릭
        Frontend->>Backend: POST /api/students/:id/counselings
        Backend->>Backend: canAccess(role, 'counselings', 'create') 확인
        Backend->>MongoDB: teachers에서 teacher_id 조회
        Backend->>MongoDB: counselings 컬렉션에 insertOne
        MongoDB-->>Backend: 저장 완료
        Backend-->>Frontend: {success: true}
        Frontend->>Backend: GET /api/students/:id/counselings (재조회)
        Frontend-->>사용자: 추가된 상담 표시
    end
```
