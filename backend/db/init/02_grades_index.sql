-- ════════════════════════════════════════════
-- 성적 조회 성능 개선 인덱스
--
-- 성적 조회 쿼리:
--   SELECT ..., (SELECT name FROM courses WHERE id = g.course_id) AS subject_name
--     FROM grades g
--    WHERE g.student_id = $1 AND g.semester = $2
--    ORDER BY g.semester, g.course_id
--
-- 인덱스가 없으면 Seq Scan으로 grades 10만 건을 모두 읽고 99,995건을 버린다.
-- 검색 조건(student_id, semester) + 정렬 키(course_id) 순서로 복합 인덱스를 만들면
-- Index Scan으로 5건만 읽고, 인덱스 순서가 곧 정렬 순서라 Sort 단계도 사라진다.
--
-- 개선 전(베이스라인) 측정: DROP INDEX idx_grades_student_semester_course;
-- ════════════════════════════════════════════
\connect student_management

CREATE INDEX IF NOT EXISTS idx_grades_student_semester_course
  ON grades (student_id, semester, course_id);
