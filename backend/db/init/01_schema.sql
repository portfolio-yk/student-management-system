-- ════════════════════════════════════════════
-- 운영 DB 스키마 (student_management)
-- ════════════════════════════════════════════
\connect student_management

CREATE TABLE users (
  id              SERIAL PRIMARY KEY,
  login_id        VARCHAR(100) NOT NULL UNIQUE,
  password        VARCHAR(100),
  name            VARCHAR(50)  NOT NULL,
  email           VARCHAR(200) NOT NULL DEFAULT '',
  role            VARCHAR(20),
  status          VARCHAR(20)  NOT NULL DEFAULT 'approved',
  social_provider VARCHAR(20),
  social_id       VARCHAR(100),
  applied_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  approved_at     TIMESTAMPTZ,
  rejected_at     TIMESTAMPTZ,
  UNIQUE (social_provider, social_id)
);

CREATE TABLE refresh_tokens (
  id         BIGSERIAL PRIMARY KEY,
  user_id    INT         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token      TEXT        NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE teachers (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  department VARCHAR(50),
  grade_year SMALLINT,
  class_num  SMALLINT
);

CREATE TABLE students (
  id          SERIAL PRIMARY KEY,
  user_id     INT      NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  grade_year  SMALLINT NOT NULL,
  class_num   SMALLINT NOT NULL,
  student_num SMALLINT NOT NULL
);
CREATE INDEX idx_students_class ON students (grade_year, class_num);

CREATE TABLE parents (
  id      SERIAL PRIMARY KEY,
  user_id INT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE student_parents (
  student_id INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  parent_id  INT NOT NULL REFERENCES parents(id)  ON DELETE CASCADE,
  PRIMARY KEY (student_id, parent_id)
);
CREATE INDEX idx_student_parents_parent ON student_parents (parent_id);

-- 강의
CREATE TABLE courses (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(100) NOT NULL UNIQUE,
  subject    VARCHAR(50)  NOT NULL,
  credit     SMALLINT     NOT NULL DEFAULT 3,
  teacher_id INT REFERENCES teachers(id) ON DELETE SET NULL
);

-- 성적
--   semester: 학기 코드 = 연도 * 10 + 학기 (예: 20241 = 2024년 1학기)
--   학생 ID + 학기로 조회하고 과목(course_id) 순으로 정렬한다.
--   (student_id, semester, course_id) 인덱스는 02_grades_index.sql 에서 생성한다.
CREATE TABLE grades (
  id          BIGSERIAL PRIMARY KEY,
  student_id  INT          NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  course_id   INT          NOT NULL REFERENCES courses(id),
  teacher_id  INT          REFERENCES teachers(id) ON DELETE SET NULL,
  semester    INT          NOT NULL,
  score       NUMERIC(5,1) NOT NULL,
  grade_level CHAR(1)      NOT NULL,
  input_date  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE counselings (
  id                 SERIAL PRIMARY KEY,
  student_id         INT         NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  teacher_id         INT         REFERENCES teachers(id) ON DELETE SET NULL,
  counseling_date    TIMESTAMPTZ NOT NULL,
  main_content       TEXT        NOT NULL,
  next_plan          TEXT        NOT NULL DEFAULT '',
  is_shared          BOOLEAN     NOT NULL DEFAULT false,
  shared_with_parent BOOLEAN     NOT NULL DEFAULT false,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_counselings_student ON counselings (student_id, counseling_date DESC);

CREATE TABLE special_notes (
  id         SERIAL PRIMARY KEY,
  student_id INT         NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  teacher_id INT         REFERENCES teachers(id) ON DELETE SET NULL,
  category   VARCHAR(50) NOT NULL,
  content    TEXT        NOT NULL,
  semester   INT         NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_special_notes_student ON special_notes (student_id, semester);

CREATE TABLE behaviors (
  id                 SERIAL PRIMARY KEY,
  student_id         INT         NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  teacher_id         INT         REFERENCES teachers(id) ON DELETE SET NULL,
  category           VARCHAR(50) NOT NULL,
  content            TEXT        NOT NULL,
  date               TIMESTAMPTZ NOT NULL,
  shared_with_parent BOOLEAN     NOT NULL DEFAULT false,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_behaviors_student ON behaviors (student_id, date DESC);

CREATE TABLE attitudes (
  id                 SERIAL PRIMARY KEY,
  student_id         INT         NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  teacher_id         INT         REFERENCES teachers(id) ON DELETE SET NULL,
  subject_name       VARCHAR(50) NOT NULL,
  rating             VARCHAR(20) NOT NULL,
  content            TEXT        NOT NULL DEFAULT '',
  date               TIMESTAMPTZ NOT NULL,
  shared_with_parent BOOLEAN     NOT NULL DEFAULT false,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_attitudes_student ON attitudes (student_id, date DESC);

CREATE TABLE attendances (
  id         SERIAL PRIMARY KEY,
  student_id INT         NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  teacher_id INT         REFERENCES teachers(id) ON DELETE SET NULL,
  date       TIMESTAMPTZ NOT NULL,
  status     VARCHAR(10) NOT NULL,
  reason     VARCHAR(50) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_attendances_student ON attendances (student_id, date DESC);

CREATE TABLE feedbacks (
  id                  SERIAL PRIMARY KEY,
  student_id          INT         NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  teacher_id          INT         REFERENCES teachers(id) ON DELETE SET NULL,
  category            VARCHAR(50) NOT NULL,
  content             TEXT        NOT NULL,
  shared_with_parent  BOOLEAN     NOT NULL DEFAULT false,
  shared_with_student BOOLEAN     NOT NULL DEFAULT false,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_feedbacks_student ON feedbacks (student_id, created_at DESC);

CREATE TABLE notifications (
  id         BIGSERIAL PRIMARY KEY,
  user_id    INT          NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       VARCHAR(30)  NOT NULL,
  message    TEXT         NOT NULL,
  student_id INT          REFERENCES students(id) ON DELETE CASCADE,
  is_read    BOOLEAN      NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user ON notifications (user_id, created_at DESC);

CREATE TABLE access_controls (
  role            VARCHAR(20) NOT NULL,
  collection_name VARCHAR(50) NOT NULL,
  permissions     JSONB       NOT NULL,
  scope           VARCHAR(20) NOT NULL DEFAULT 'none',
  PRIMARY KEY (role, collection_name)
);

-- ════════════════════════════════════════════
-- 분석 DB 스키마 (student_analytics)
--   조회 조건으로 쓰는 컬럼만 정규화하고, 나머지 집계 결과는 doc(JSONB)에 저장한다.
-- ════════════════════════════════════════════
\connect student_analytics

CREATE TABLE student_summaries (
  student_id       INT PRIMARY KEY,
  name             VARCHAR(50) NOT NULL,
  grade_year       SMALLINT    NOT NULL,
  class_num        SMALLINT    NOT NULL,
  overall_avg      NUMERIC(5,1),
  latest_avg       NUMERIC(5,1),
  absence          INT         NOT NULL DEFAULT 0,
  late             INT         NOT NULL DEFAULT 0,
  counseling_count INT         NOT NULL DEFAULT 0,
  risk_score       INT         NOT NULL DEFAULT 0,
  risk_level       VARCHAR(10) NOT NULL,
  doc              JSONB       NOT NULL,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_ss_class ON student_summaries (grade_year, class_num);
CREATE INDEX idx_ss_risk  ON student_summaries (risk_level, risk_score DESC);

CREATE TABLE subject_summaries (
  grade_year   SMALLINT     NOT NULL,
  class_num    SMALLINT     NOT NULL,
  year         SMALLINT     NOT NULL,
  semester     SMALLINT     NOT NULL,
  subject_name VARCHAR(100) NOT NULL,
  doc          JSONB        NOT NULL,
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  PRIMARY KEY (grade_year, class_num, year, semester, subject_name)
);

CREATE TABLE class_summaries (
  grade_year SMALLINT    NOT NULL,
  class_num  SMALLINT    NOT NULL,
  doc        JSONB       NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (grade_year, class_num)
);

CREATE TABLE grade_trends (
  student_id   INT          NOT NULL,
  subject_name VARCHAR(100) NOT NULL,
  name         VARCHAR(50)  NOT NULL,
  grade_year   SMALLINT     NOT NULL,
  class_num    SMALLINT     NOT NULL,
  trend        VARCHAR(10)  NOT NULL,
  score_delta  NUMERIC(5,1),
  latest_score NUMERIC(5,1),
  doc          JSONB        NOT NULL,
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, subject_name)
);
CREATE INDEX idx_gt_class ON grade_trends (grade_year, class_num);
CREATE INDEX idx_gt_trend ON grade_trends (trend);
