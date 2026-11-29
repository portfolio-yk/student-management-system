-- 성적 조회 쿼리 실행계획 확인 (server.js GET /api/students/:id/grades 와 동일)
--   docker compose exec -T postgres psql -U postgres -d student_management < perf/explain.sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT g.id, g.student_id, g.course_id,
       (SELECT c.name FROM courses c WHERE c.id = g.course_id) AS subject_name,
       g.score, g.grade_level, g.semester, g.input_date
  FROM grades g
 WHERE g.student_id = 1234 AND g.semester = 20241
 ORDER BY g.semester, g.course_id;
