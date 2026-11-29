-- ════════════════════════════════════════════
-- 기본 데이터: 권한 설정 + 관리자/교사 계정
--   비밀번호는 모두 password123 (bcrypt)
-- ════════════════════════════════════════════
\connect student_management

INSERT INTO access_controls (role, collection_name, permissions, scope) VALUES
  ('teacher', 'students',      '{"read":true,"create":true,"update":true,"delete":false}', 'all'),
  ('teacher', 'grades',        '{"read":true,"create":true,"update":true,"delete":false}', 'all'),
  ('teacher', 'courses',       '{"read":true,"create":true,"update":true,"delete":false}', 'all'),
  ('teacher', 'counselings',   '{"read":true,"create":true,"update":true,"delete":false}', 'all'),
  ('teacher', 'special_notes', '{"read":true,"create":true,"update":true,"delete":false}', 'all'),
  ('teacher', 'behaviors',     '{"read":true,"create":true,"update":true,"delete":false}', 'all'),
  ('teacher', 'attitudes',     '{"read":true,"create":true,"update":true,"delete":false}', 'all'),
  ('teacher', 'attendances',   '{"read":true,"create":true,"update":true,"delete":false}', 'all'),
  ('teacher', 'feedbacks',     '{"read":true,"create":true,"update":true,"delete":false}', 'all'),
  ('parent',  'students',      '{"read":true,"create":false,"update":false,"delete":false}', 'own'),
  ('parent',  'grades',        '{"read":true,"create":false,"update":false,"delete":false}', 'own'),
  ('parent',  'courses',       '{"read":true,"create":false,"update":false,"delete":false}', 'all'),
  ('parent',  'counselings',   '{"read":true,"create":false,"update":false,"delete":false}', 'own'),
  ('parent',  'special_notes', '{"read":true,"create":false,"update":false,"delete":false}', 'own'),
  ('parent',  'behaviors',     '{"read":true,"create":false,"update":false,"delete":false}', 'own'),
  ('parent',  'attitudes',     '{"read":true,"create":false,"update":false,"delete":false}', 'own'),
  ('parent',  'attendances',   '{"read":true,"create":false,"update":false,"delete":false}', 'own'),
  ('parent',  'feedbacks',     '{"read":true,"create":false,"update":false,"delete":false}', 'own'),
  ('student', 'grades',        '{"read":true,"create":false,"update":false,"delete":false}', 'own'),
  ('student', 'courses',       '{"read":true,"create":false,"update":false,"delete":false}', 'all'),
  ('student', 'feedbacks',     '{"read":true,"create":false,"update":false,"delete":false}', 'own');

INSERT INTO users (login_id, password, name, role, status) VALUES
  ('admin',          '$2b$10$YwwwsARCdxWFek.n85OKK.l2C5JNUcbQAHX0H2zn0vvgcMaIzaIL6', '관리자', 'master',  'approved'),
  ('teacher_kim',    '$2b$10$YwwwsARCdxWFek.n85OKK.l2C5JNUcbQAHX0H2zn0vvgcMaIzaIL6', '김선생', 'teacher', 'approved'),
  ('teacher_park',   '$2b$10$YwwwsARCdxWFek.n85OKK.l2C5JNUcbQAHX0H2zn0vvgcMaIzaIL6', '박선생', 'teacher', 'approved');

INSERT INTO teachers (user_id, department, grade_year, class_num)
SELECT id, '수학', 2, 3 FROM users WHERE login_id = 'teacher_kim';
INSERT INTO teachers (user_id, department, grade_year, class_num)
SELECT id, '영어', 1, 2 FROM users WHERE login_id = 'teacher_park';
