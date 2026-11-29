require('dotenv').config();
const express = require('express');
const { connectProducer, publish } = require('./kafka');
const Redis = require('ioredis');
const redis = new Redis({ host: process.env.REDIS_HOST || '127.0.0.1', port: 6379 });
redis.on('connect', () => console.log('✅ Redis 연결 성공'));
redis.on('error', (e) => console.warn('⚠️ Redis 오류:', e.message));
const { pool, analyticsPool, withTransaction, semesterCode, splitSemester } = require('./db');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json());

const ACCESS_SECRET = process.env.ACCESS_TOKEN_SECRET;
const REFRESH_SECRET = process.env.REFRESH_TOKEN_SECRET;
const ACCESS_EXPIRES = process.env.ACCESS_TOKEN_EXPIRES;
const REFRESH_EXPIRES = process.env.REFRESH_TOKEN_EXPIRES;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// ── JWT 토큰 생성 ──
function generateTokens(payload) {
  const accessToken = jwt.sign(payload, ACCESS_SECRET, { expiresIn: ACCESS_EXPIRES });
  const refreshToken = jwt.sign(payload, REFRESH_SECRET, { expiresIn: REFRESH_EXPIRES });
  return { accessToken, refreshToken };
}

async function saveRefreshToken(userId, token) {
  await pool.query(
    'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)',
    [userId, token, new Date(Date.now() + REFRESH_TTL_MS)],
  );
}

// ── 인증 미들웨어 ──
function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return res.status(401).json({ message: '토큰이 없습니다.' });
  try {
    req.user = jwt.verify(auth.slice(7), ACCESS_SECRET);
    next();
  } catch (e) {
    res.status(401).json({ message: '토큰이 만료되었거나 유효하지 않습니다.' });
  }
}

// ── PostgreSQL ──
let accessControlsCache = {}; // { 'teacher:grades': { permissions, scope }, ... }

async function connectDB() {
  await pool.query('SELECT 1');
  console.log('✅ PostgreSQL 연결 성공!');
  await loadAccessControls();
  await connectProducer().catch(e =>
    console.warn('⚠️ Kafka 연결 실패 (분석 DB 실시간 동기화 비활성화):', e.message)
  );
}

async function loadAccessControls() {
  const { rows } = await pool.query('SELECT role, collection_name, permissions, scope FROM access_controls');
  accessControlsCache = {};
  rows.forEach(c => {
    accessControlsCache[`${c.role}:${c.collection_name}`] = { permissions: c.permissions, scope: c.scope };
  });
  console.log('✅ 권한 설정 로드 완료');
}

// ── 권한 확인 헬퍼 ──
function canAccess(role, collection, operation) {
  return accessControlsCache[`${role}:${collection}`]?.permissions[operation] === true;
}
function forbidden(res) {
  return res.status(403).json({ message: '해당 작업에 대한 권한이 없습니다.' });
}

// ── 공통 헬퍼 ──
function calcGradeLevel(score) {
  if (score >= 90) return '1'; if (score >= 80) return '2'; if (score >= 70) return '3';
  if (score >= 60) return '4'; if (score >= 50) return '5'; if (score >= 40) return '6';
  if (score >= 30) return '7'; if (score >= 20) return '8'; return '9';
}

async function getTeacherId(userId) {
  const { rows } = await pool.query('SELECT id FROM teachers WHERE user_id = $1', [userId]);
  if (!rows[0]) throw new Error(`teachers 테이블에 user_id(${userId})에 해당하는 교사 레코드가 없습니다.`);
  return rows[0].id;
}

// 날짜 범위 조건을 conds/params 에 추가
function addDateRange(conds, params, column, startDate, endDate) {
  if (startDate) {
    params.push(new Date(startDate));
    conds.push(`${column} >= $${params.length}`);
  }
  if (endDate) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    params.push(end);
    conds.push(`${column} <= $${params.length}`);
  }
}

const STUDENT_COLUMNS = `
  s.id AS "_id", s.user_id, s.grade_year, s.class_num, s.student_num, u.name`;

// 학생 + 학부모 수신자 조회
async function getStudentRecipients(studentId) {
  const { rows } = await pool.query(
    `SELECT s.id, s.user_id, u.name,
            COALESCE(array_agg(p.user_id) FILTER (WHERE p.user_id IS NOT NULL), '{}') AS parent_user_ids
       FROM students s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN student_parents sp ON sp.student_id = s.id
       LEFT JOIN parents p ON p.id = sp.parent_id
      WHERE s.id = $1
      GROUP BY s.id, u.name`, [studentId]);
  const student = rows[0];
  if (!student) return { student: null, recipients: [], parentUserIds: [] };
  return {
    student,
    parentUserIds: student.parent_user_ids,
    recipients: [student.user_id, ...student.parent_user_ids],
  };
}

// 알림 생성
async function createNotifications(studentId, type, message, recipientUserIds) {
  if (!recipientUserIds?.length) return;
  await pool.query(
    `INSERT INTO notifications (user_id, type, message, student_id)
     SELECT uid, $2, $3, $4 FROM unnest($1::int[]) AS uid`,
    [recipientUserIds, type, message, studentId],
  );
  // 알림 받은 사용자의 캐시 무효화
  await Promise.all(recipientUserIds.map(uid => redis.del(`notifications:${uid}`).catch(() => null)));
}

connectDB().catch(e => console.error('❌ PostgreSQL 연결 실패:', e.message));

// :id 파라미터는 정수만 허용
app.param('id', (req, res, next, value) => {
  if (!/^\d+$/.test(value)) return res.status(400).json({ message: '잘못된 ID 형식입니다.' });
  next();
});

// ════════════════════════════════════════════
// 공개 라우트 (인증 불필요)
// ════════════════════════════════════════════

app.post('/api/login', async (req, res) => {
  const { login_id, password } = req.body;
  try {
    const { rows } = await pool.query('SELECT * FROM users WHERE login_id = $1', [login_id]);
    const user = rows[0];
    if (!user || !user.password) return res.status(401).json({ message: "아이디나 비밀번호가 틀렸습니다." });

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).json({ message: "아이디나 비밀번호가 틀렸습니다." });

    const payload = { user_id: String(user.id), role: user.role, name: user.name };
    const { accessToken, refreshToken } = generateTokens(payload);
    await saveRefreshToken(user.id, refreshToken);

    res.json({ success: true, accessToken, refreshToken, user_id: user.id, role: user.role, name: user.name });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/auth/refresh', async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) return res.status(401).json({ message: '리프레시 토큰이 없습니다.' });
  try {
    const payload = jwt.verify(refreshToken, REFRESH_SECRET);
    const { rowCount } = await pool.query('DELETE FROM refresh_tokens WHERE token = $1', [refreshToken]);
    if (!rowCount) return res.status(401).json({ message: '유효하지 않은 리프레시 토큰입니다.' });

    const newPayload = { user_id: payload.user_id, role: payload.role, name: payload.name };
    const { accessToken, refreshToken: newRefreshToken } = generateTokens(newPayload);
    await saveRefreshToken(Number(payload.user_id), newRefreshToken);

    res.json({ accessToken, refreshToken: newRefreshToken });
  } catch (e) {
    res.status(401).json({ message: '리프레시 토큰이 만료되었습니다. 다시 로그인하세요.' });
  }
});

app.post('/api/logout', async (req, res) => {
  const { refreshToken } = req.body;
  try {
    if (refreshToken) await pool.query('DELETE FROM refresh_tokens WHERE token = $1', [refreshToken]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 소셜 로그인 공통 처리 ──
async function handleSocialLogin(res, { provider, social_id, name, email }) {
  const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

  // 기존 소셜 계정 조회, 없으면 pending 상태로 생성
  let { rows } = await pool.query(
    'SELECT * FROM users WHERE social_provider = $1 AND social_id = $2', [provider, social_id]);
  let user = rows[0];
  if (!user) {
    ({ rows } = await pool.query(
      `INSERT INTO users (login_id, password, name, email, role, status, social_provider, social_id)
       VALUES ($1, NULL, $2, $3, NULL, 'pending', $4, $5) RETURNING *`,
      [`${provider}_${social_id}`, name, email || '', provider, social_id]));
    user = rows[0];
  }

  if (user.status !== 'approved') {
    return res.redirect(`${FRONTEND_URL}/social-callback?error=pending`);
  }

  const payload = { user_id: String(user.id), role: user.role, name: user.name };
  const { accessToken, refreshToken } = generateTokens(payload);
  await saveRefreshToken(user.id, refreshToken);

  const params = new URLSearchParams({
    accessToken,
    refreshToken,
    user_id: String(user.id),
    role: user.role,
    name: user.name,
  });
  res.redirect(`${FRONTEND_URL}/social-callback?${params.toString()}`);
}

// ── 카카오 로그인 ──
app.get('/api/auth/kakao', (req, res) => {
  const url = `https://kauth.kakao.com/oauth/authorize?client_id=${process.env.KAKAO_CLIENT_ID}&redirect_uri=${encodeURIComponent(process.env.KAKAO_REDIRECT_URI)}&response_type=code`;
  res.redirect(url);
});

app.get('/api/auth/kakao/callback', async (req, res) => {
  const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
  try {
    const { code } = req.query;

    // 1. 토큰 발급
    const tokenRes = await fetch('https://kauth.kakao.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: process.env.KAKAO_CLIENT_ID,
        redirect_uri: process.env.KAKAO_REDIRECT_URI,
        code,
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) throw new Error('카카오 토큰 발급 실패');

    // 2. 유저 정보 조회
    const userRes = await fetch('https://kapi.kakao.com/v2/user/me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const userData = await userRes.json();

    await handleSocialLogin(res, {
      provider: 'kakao',
      social_id: String(userData.id),
      name: userData.kakao_account?.profile?.nickname || '카카오유저',
      email: userData.kakao_account?.email || '',
    });
  } catch (e) {
    console.error('[카카오 로그인 오류]', e.message);
    res.redirect(`${FRONTEND_URL}/social-callback?error=failed`);
  }
});

// ── 네이버 로그인 ──
app.get('/api/auth/naver', (req, res) => {
  const state = Math.random().toString(36).substring(2, 12);
  const url = `https://nid.naver.com/oauth2.0/authorize?response_type=code&client_id=${process.env.NAVER_CLIENT_ID}&redirect_uri=${encodeURIComponent(process.env.NAVER_REDIRECT_URI)}&state=${state}`;
  res.redirect(url);
});

app.get('/api/auth/naver/callback', async (req, res) => {
  const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
  try {
    const { code, state } = req.query;

    // 1. 토큰 발급
    const tokenRes = await fetch('https://nid.naver.com/oauth2.0/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: process.env.NAVER_CLIENT_ID,
        client_secret: process.env.NAVER_CLIENT_SECRET,
        redirect_uri: process.env.NAVER_REDIRECT_URI,
        code,
        state,
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) throw new Error('네이버 토큰 발급 실패');

    // 2. 유저 정보 조회
    const userRes = await fetch('https://openapi.naver.com/v1/nid/me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const userData = await userRes.json();

    await handleSocialLogin(res, {
      provider: 'naver',
      social_id: userData.response.id,
      name: userData.response.name || '네이버유저',
      email: userData.response.email || '',
    });
  } catch (e) {
    console.error('[네이버 로그인 오류]', e.message);
    res.redirect(`${FRONTEND_URL}/social-callback?error=failed`);
  }
});

// ════════════════════════════════════════════
// 인증 필요 라우트
// ════════════════════════════════════════════
app.use(authMiddleware);

// ── 학생 목록 ──
//   ?limit=&offset= 를 주면 페이지 단위로 조회한다 (없으면 전체).
app.get('/api/students', async (req, res) => {
  const { role, user_id } = req.user;
  try {
    if (!canAccess(role, 'students', 'read')) return forbidden(res);

    const params = [];
    let where = '';
    if (role === 'parent') {
      params.push(user_id);
      where = `WHERE s.id IN (SELECT sp.student_id FROM student_parents sp
                               JOIN parents p ON p.id = sp.parent_id WHERE p.user_id = $1)`;
    } else if (role !== 'teacher') {
      return forbidden(res);
    }

    let page = '';
    if (req.query.limit) {
      params.push(Math.min(parseInt(req.query.limit, 10) || 20, 200));
      page += ` LIMIT $${params.length}`;
      params.push(Math.max(parseInt(req.query.offset, 10) || 0, 0));
      page += ` OFFSET $${params.length}`;
    }

    const { rows } = await pool.query(
      `SELECT ${STUDENT_COLUMNS} FROM students s JOIN users u ON u.id = s.user_id
       ${where} ORDER BY s.id${page}`, params);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 학생 단건 조회 ──
app.get('/api/students/:id', async (req, res) => {
  if (!canAccess(req.user.role, 'students', 'read')) return forbidden(res);
  try {
    const { rows } = await pool.query(
      `SELECT ${STUDENT_COLUMNS},
              COALESCE((SELECT array_agg(p.user_id) FROM student_parents sp
                          JOIN parents p ON p.id = sp.parent_id
                         WHERE sp.student_id = s.id), '{}') AS parent_ids
         FROM students s JOIN users u ON u.id = s.user_id
        WHERE s.id = $1`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ message: "학생을 찾을 수 없습니다." });
    res.json(rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 강의 목록 ──
app.get('/api/courses', async (req, res) => {
  if (!canAccess(req.user.role, 'courses', 'read')) return forbidden(res);
  try {
    const { rows } = await pool.query(
      'SELECT id AS "_id", name, subject, credit, teacher_id FROM courses ORDER BY id');
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 성적 조회 ──
//   학생 ID + 학기로 조회하고 과목(course_id) 순으로 정렬한다.
//   인덱스: grades (student_id, semester, course_id)  → db/init/02_grades_index.sql
//   인덱스 순서가 곧 정렬 순서라 실행계획에 Sort 단계가 없다.
app.get('/api/students/:id/grades', async (req, res) => {
  if (!canAccess(req.user.role, 'grades', 'read')) return forbidden(res);
  try {
    const params = [req.params.id];
    let semCond = '';
    if (req.query.year && req.query.semester) {
      params.push(semesterCode(req.query.year, req.query.semester));
      semCond = 'AND g.semester = $2';
    }
    const { rows } = await pool.query(
      // 강의명은 스칼라 서브쿼리(courses PK 조회)로 가져와 grades 인덱스 순서를 그대로 유지한다.
      `SELECT g.id AS "_id", g.student_id, g.course_id,
              (SELECT c.name FROM courses c WHERE c.id = g.course_id) AS subject_name,
              g.score, g.grade_level, g.semester AS semester_code, g.input_date
         FROM grades g
        WHERE g.student_id = $1 ${semCond}
        ORDER BY g.semester, g.course_id`, params);

    // 학기별 총점/평균 (기존 응답 형식 유지)
    const totals = {};
    for (const r of rows) {
      const t = (totals[r.semester_code] ||= { sum: 0, n: 0 });
      t.sum += r.score; t.n++;
    }
    res.json(rows.map(({ semester_code, ...r }) => {
      const t = totals[semester_code];
      return {
        ...r,
        ...splitSemester(semester_code),
        total_score: t.sum,
        average: Math.round((t.sum / t.n) * 10) / 10,
      };
    }));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 성적 저장 (학기+연도 단위 전체 교체) ──
app.put('/api/students/:id/grades', async (req, res) => {
  if (!canAccess(req.user.role, 'grades', 'create')) return forbidden(res);
  try {
    const studentId = Number(req.params.id);
    const { semester, year, grades } = req.body;

    if (!Array.isArray(grades) || !semester || !year)
      return res.status(400).json({ error: "semester, year, grades 배열이 필요합니다." });

    const teacherId = await getTeacherId(req.user.user_id);
    const code = semesterCode(year, semester);

    await withTransaction(async (client) => {
      await client.query('DELETE FROM grades WHERE student_id = $1 AND semester = $2', [studentId, code]);
      for (const g of grades) {
        const score = Number(g.score);
        const { rows: [course] } = await client.query(
          `INSERT INTO courses (name, subject) VALUES ($1, $1)
           ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [g.subject_name]);
        await client.query(
          `INSERT INTO grades (student_id, course_id, teacher_id, semester, score, grade_level)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [studentId, course.id, teacherId, code, score, calcGradeLevel(score)]);
      }
    });

    const { student, recipients } = await getStudentRecipients(studentId);
    await createNotifications(studentId, 'grade_update',
      `${student?.name || '학생'}의 ${year}년 ${semester}학기 성적이 업데이트되었습니다.`, recipients);
    await publish('grade-updated', {
      student_id: studentId,
      year:       parseInt(year),
      semester:   parseInt(semester),
    });

    res.json({ success: true });
  } catch (error) {
    console.error("성적 저장 에러:", error);
    res.status(500).json({ error: error.message });
  }
});

// ── 담임 여부 확인 헬퍼 ──
// 교사가 해당 학생 반의 담임인지 확인 (grade_year + class_num 일치)
async function isHomeRoomTeacher(userId, studentId) {
  const { rows } = await pool.query(
    `SELECT 1 FROM teachers t JOIN students s
        ON s.grade_year = t.grade_year AND s.class_num = t.class_num
      WHERE t.user_id = $1 AND s.id = $2`, [userId, studentId]);
  return rows.length > 0;
}

// ── 전체 상담 목록 (상담 목록 페이지) ──
app.get('/api/counselings', async (req, res) => {
  if (!canAccess(req.user.role, 'counselings', 'read')) return forbidden(res);
  try {
    const conds = [];
    const params = [];
    if (req.user.role === 'parent') {
      // 학부모: 학부모 공개 상담만
      conds.push('c.shared_with_parent = true');
    } else if (req.user.role === 'teacher') {
      // 교사: 담임 반 학생 상담(전체) + 다른 반 학생 상담(is_shared: true만)
      const { rows: [teacher] } = await pool.query(
        'SELECT grade_year, class_num FROM teachers WHERE user_id = $1', [req.user.user_id]);
      if (!teacher) return res.status(400).json({ message: '교사 정보를 찾을 수 없습니다.' });
      params.push(teacher.grade_year, teacher.class_num);
      conds.push('((s.grade_year = $1 AND s.class_num = $2) OR c.is_shared = true)');
    }
    addDateRange(conds, params, 'c.counseling_date', req.query.startDate, req.query.endDate);

    const { rows } = await pool.query(
      `SELECT c.id AS "_id", c.student_id, c.teacher_id, c.counseling_date, c.main_content, c.next_plan,
              c.is_shared, c.shared_with_parent, c.created_at, u.name AS student_name
         FROM counselings c
         JOIN students s ON s.id = c.student_id
         JOIN users u ON u.id = s.user_id
        ${conds.length ? 'WHERE ' + conds.join(' AND ') : ''}
        ORDER BY c.counseling_date DESC`, params);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 학생별 상담 조회 (날짜 필터) ──
app.get('/api/students/:id/counselings', async (req, res) => {
  if (!canAccess(req.user.role, 'counselings', 'read')) return forbidden(res);
  try {
    const conds = ['student_id = $1'];
    const params = [req.params.id];
    if (req.user.role === 'parent') {
      conds.push('shared_with_parent = true');
    } else if (req.user.role === 'teacher') {
      // 담임이 아닌 교사는 is_shared: true 상담만 조회
      const homeRoom = await isHomeRoomTeacher(req.user.user_id, req.params.id);
      if (!homeRoom) conds.push('is_shared = true');
    }
    addDateRange(conds, params, 'counseling_date', req.query.startDate, req.query.endDate);

    const { rows } = await pool.query(
      `SELECT id AS "_id", student_id, teacher_id, counseling_date, main_content, next_plan,
              is_shared, shared_with_parent, created_at
         FROM counselings WHERE ${conds.join(' AND ')} ORDER BY counseling_date DESC`, params);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 상담 추가 ──
app.post('/api/students/:id/counselings', async (req, res) => {
  if (!canAccess(req.user.role, 'counselings', 'create')) return forbidden(res);
  try {
    const studentId = Number(req.params.id);
    const { counseling_date, main_content, next_plan, is_shared, shared_with_parent } = req.body;
    const teacherId = await getTeacherId(req.user.user_id);

    const { rows: [row] } = await pool.query(
      `INSERT INTO counselings (student_id, teacher_id, counseling_date, main_content, next_plan, is_shared, shared_with_parent)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [studentId, teacherId, new Date(counseling_date), main_content, next_plan || '', !!is_shared, !!shared_with_parent]);

    if (shared_with_parent) {
      const { student, parentUserIds } = await getStudentRecipients(studentId);
      await createNotifications(studentId, 'counseling_added',
        `${student?.name || '학생'}의 상담 내역이 공유되었습니다.`, parentUserIds);
    }
    await publish('counseling-updated', { student_id: studentId });
    res.json({ success: true, _id: row.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 상담 수정 ──
app.put('/api/counselings/:id', async (req, res) => {
  if (!canAccess(req.user.role, 'counselings', 'update')) return forbidden(res);
  try {
    const { counseling_date, main_content, next_plan, is_shared, shared_with_parent } = req.body;
    const { rows } = await pool.query(
      `UPDATE counselings SET counseling_date = $2, main_content = $3, next_plan = $4,
              is_shared = $5, shared_with_parent = $6
        WHERE id = $1 RETURNING student_id`,
      [req.params.id, new Date(counseling_date), main_content, next_plan || '', !!is_shared, !!shared_with_parent]);
    if (rows[0]) await publish('counseling-updated', { student_id: rows[0].student_id });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 특기사항 조회 ──
app.get('/api/students/:id/special-notes', async (req, res) => {
  if (!canAccess(req.user.role, 'special_notes', 'read')) return forbidden(res);
  try {
    const params = [req.params.id];
    let semCond = '';
    if (req.query.year && req.query.semester) {
      params.push(semesterCode(req.query.year, req.query.semester));
      semCond = 'AND semester = $2';
    }
    const { rows } = await pool.query(
      `SELECT id AS "_id", student_id, teacher_id, category, content, semester AS semester_code, created_at
         FROM special_notes WHERE student_id = $1 ${semCond} ORDER BY id`, params);
    res.json(rows.map(({ semester_code, ...r }) => ({ ...r, ...splitSemester(semester_code) })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 특기사항 저장 ──
app.put('/api/students/:id/special-notes', async (req, res) => {
  if (!canAccess(req.user.role, 'special_notes', 'create')) return forbidden(res);
  try {
    const studentId = Number(req.params.id);
    const { semester, year, notes } = req.body;
    if (!Array.isArray(notes) || !semester || !year)
      return res.status(400).json({ error: "semester, year, notes 배열이 필요합니다." });

    const teacherId = await getTeacherId(req.user.user_id);
    const code = semesterCode(year, semester);
    await withTransaction(async (client) => {
      await client.query('DELETE FROM special_notes WHERE student_id = $1 AND semester = $2', [studentId, code]);
      for (const n of notes) {
        await client.query(
          `INSERT INTO special_notes (student_id, teacher_id, category, content, semester)
           VALUES ($1, $2, $3, $4, $5)`, [studentId, teacherId, n.category, n.content, code]);
      }
    });
    await publish('special-notes-updated', { student_id: studentId });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 행동특성 조회 (날짜·분류 필터, 학부모는 shared_with_parent=true만) ──
app.get('/api/students/:id/behaviors', async (req, res) => {
  if (!canAccess(req.user.role, 'behaviors', 'read')) return forbidden(res);
  try {
    const conds = ['student_id = $1'];
    const params = [req.params.id];
    if (req.user.role === 'parent') conds.push('shared_with_parent = true');
    if (req.query.category) { params.push(req.query.category); conds.push(`category = $${params.length}`); }
    addDateRange(conds, params, 'date', req.query.startDate, req.query.endDate);

    const { rows } = await pool.query(
      `SELECT id AS "_id", student_id, teacher_id, category, content, date, shared_with_parent, created_at
         FROM behaviors WHERE ${conds.join(' AND ')} ORDER BY date DESC`, params);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 행동특성 추가 (shared_with_parent 포함) ──
app.post('/api/students/:id/behaviors', async (req, res) => {
  if (!canAccess(req.user.role, 'behaviors', 'create')) return forbidden(res);
  try {
    const studentId = Number(req.params.id);
    const { category, content, date, shared_with_parent } = req.body;
    const teacherId = await getTeacherId(req.user.user_id);
    const { rows: [row] } = await pool.query(
      `INSERT INTO behaviors (student_id, teacher_id, category, content, date, shared_with_parent)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [studentId, teacherId, category, content, new Date(date), !!shared_with_parent]);
    await publish('behavior-updated', { student_id: studentId });
    res.json({ success: true, _id: row.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 수업태도 조회 (날짜·과목 필터, 학부모는 shared_with_parent=true만) ──
app.get('/api/students/:id/attitudes', async (req, res) => {
  if (!canAccess(req.user.role, 'attitudes', 'read')) return forbidden(res);
  try {
    const conds = ['student_id = $1'];
    const params = [req.params.id];
    if (req.user.role === 'parent') conds.push('shared_with_parent = true');
    if (req.query.subject_name) { params.push(req.query.subject_name); conds.push(`subject_name = $${params.length}`); }
    addDateRange(conds, params, 'date', req.query.startDate, req.query.endDate);

    const { rows } = await pool.query(
      `SELECT id AS "_id", student_id, teacher_id, subject_name, rating, content, date, shared_with_parent, created_at
         FROM attitudes WHERE ${conds.join(' AND ')} ORDER BY date DESC`, params);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 수업태도 추가 (shared_with_parent 포함) ──
app.post('/api/students/:id/attitudes', async (req, res) => {
  if (!canAccess(req.user.role, 'attitudes', 'create')) return forbidden(res);
  try {
    const studentId = Number(req.params.id);
    const { subject_name, rating, content, date, shared_with_parent } = req.body;
    const teacherId = await getTeacherId(req.user.user_id);
    const { rows: [row] } = await pool.query(
      `INSERT INTO attitudes (student_id, teacher_id, subject_name, rating, content, date, shared_with_parent)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [studentId, teacherId, subject_name, rating, content || '', new Date(date), !!shared_with_parent]);
    await publish('attitude-updated', { student_id: studentId });
    res.json({ success: true, _id: row.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 출결 조회 ──
app.get('/api/students/:id/attendances', async (req, res) => {
  if (!canAccess(req.user.role, 'attendances', 'read')) return forbidden(res);
  try {
    const conds = ['student_id = $1'];
    const params = [req.params.id];
    addDateRange(conds, params, 'date', req.query.startDate, req.query.endDate);
    const { rows } = await pool.query(
      `SELECT id AS "_id", student_id, teacher_id, date, status, reason, created_at
         FROM attendances WHERE ${conds.join(' AND ')} ORDER BY date DESC`, params);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 출결 추가 ──
app.post('/api/students/:id/attendances', async (req, res) => {
  if (!canAccess(req.user.role, 'attendances', 'create')) return forbidden(res);
  try {
    const studentId = Number(req.params.id);
    const { date, status, reason } = req.body;
    const teacherId = await getTeacherId(req.user.user_id);
    const { rows: [row] } = await pool.query(
      `INSERT INTO attendances (student_id, teacher_id, date, status, reason)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [studentId, teacherId, new Date(date), status, reason || '']);
    await publish('attendance-updated', { student_id: studentId });
    res.json({ success: true, _id: row.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ════════════════════════════════════════════
// 피드백
// ════════════════════════════════════════════

app.get('/api/students/:id/feedbacks', async (req, res) => {
  if (!canAccess(req.user.role, 'feedbacks', 'read')) return forbidden(res);
  try {
    const conds = ['student_id = $1'];
    const params = [req.params.id];
    if (req.user.role === 'parent') conds.push('shared_with_parent = true');
    if (req.user.role === 'student') conds.push('shared_with_student = true');
    if (req.query.category) { params.push(req.query.category); conds.push(`category = $${params.length}`); }
    addDateRange(conds, params, 'created_at', req.query.startDate, req.query.endDate);
    const { rows } = await pool.query(
      `SELECT id AS "_id", student_id, teacher_id, category, content,
              shared_with_parent, shared_with_student, created_at
         FROM feedbacks WHERE ${conds.join(' AND ')} ORDER BY created_at DESC`, params);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/students/:id/feedbacks', async (req, res) => {
  if (!canAccess(req.user.role, 'feedbacks', 'create')) return forbidden(res);
  try {
    const studentId = Number(req.params.id);
    const { category, content, shared_with_parent, shared_with_student } = req.body;
    const teacherId = await getTeacherId(req.user.user_id);

    const { rows: [row] } = await pool.query(
      `INSERT INTO feedbacks (student_id, teacher_id, category, content, shared_with_parent, shared_with_student)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [studentId, teacherId, category, content, !!shared_with_parent, !!shared_with_student]);

    const { student, parentUserIds } = await getStudentRecipients(studentId);
    const notifTargets = [];
    if (shared_with_parent) notifTargets.push(...parentUserIds);
    if (shared_with_student) notifTargets.push(student?.user_id);
    await createNotifications(studentId, 'feedback_added',
      `${student?.name || '학생'}에게 새 피드백이 작성되었습니다.`, notifTargets.filter(Boolean));
    await publish('feedback-updated', { student_id: studentId });
    res.json({ success: true, _id: row.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/feedbacks/:id', async (req, res) => {
  if (!canAccess(req.user.role, 'feedbacks', 'update')) return forbidden(res);
  try {
    const { category, content, shared_with_parent, shared_with_student } = req.body;
    const { rows } = await pool.query(
      `UPDATE feedbacks SET category = $2, content = $3, shared_with_parent = $4, shared_with_student = $5
        WHERE id = $1 RETURNING student_id`,
      [req.params.id, category, content, !!shared_with_parent, !!shared_with_student]);
    if (rows[0]) await publish('feedback-updated', { student_id: rows[0].student_id });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ════════════════════════════════════════════
// 알림
// ════════════════════════════════════════════

app.get('/api/notifications', async (req, res) => {
  const cacheKey = `notifications:${req.user.user_id}`;
  try {
    // Redis 캐시 확인
    const cached = await redis.get(cacheKey).catch(() => null);
    if (cached) {
      return res.json(JSON.parse(cached));
    }

    // 캐시 없으면 DB 조회 (학생 정보 join 포함)
    const { rows: notifications } = await pool.query(
      `SELECT n.id AS "_id", n.user_id, n.type, n.message, n.student_id, n.is_read, n.created_at,
              u.name AS student_name, s.grade_year, s.class_num
         FROM notifications n
         LEFT JOIN students s ON s.id = n.student_id
         LEFT JOIN users u ON u.id = s.user_id
        WHERE n.user_id = $1
        ORDER BY n.created_at DESC
        LIMIT 20`, [req.user.user_id]);

    // 30초 캐시 저장
    redis.setex(cacheKey, 30, JSON.stringify(notifications))
      .catch(e => console.error('❌ 캐시 저장 실패:', e.message));

    res.json(notifications);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/notifications/read-all', async (req, res) => {
  try {
    await pool.query(
      'UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false', [req.user.user_id]);
    // 읽음 처리 시 캐시 무효화
    await redis.del(`notifications:${req.user.user_id}`).catch(() => null);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ════════════════════════════════════════════
// AI 챗봇 API (RAG)
// ════════════════════════════════════════════

app.post('/api/chat', async (req, res) => {
  const { question, history = [] } = req.body;
  if (!question?.trim()) return res.status(400).json({ error: '질문을 입력하세요.' });
  try {
    const { chat } = require('./chatService');
    const result = await chat(question, history);
    res.json(result);
  } catch (error) {
    console.error('챗봇 오류:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// ════════════════════════════════════════════
// Analytics API (student_analytics DB)
// ════════════════════════════════════════════

function classFilter(query) {
  const conds = [];
  const params = [];
  if (query.grade_year) { params.push(parseInt(query.grade_year)); conds.push(`grade_year = $${params.length}`); }
  if (query.class_num)  { params.push(parseInt(query.class_num));  conds.push(`class_num = $${params.length}`); }
  return { where: conds.length ? 'WHERE ' + conds.join(' AND ') : '', params };
}

app.get('/api/analytics/class', async (req, res) => {
  try {
    const { rows } = await analyticsPool.query('SELECT doc FROM class_summaries ORDER BY grade_year, class_num');
    res.json(rows.map(r => r.doc));
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/analytics/students', async (req, res) => {
  try {
    const { where, params } = classFilter(req.query);
    const { rows } = await analyticsPool.query(`SELECT doc FROM student_summaries ${where} ORDER BY student_id`, params);
    res.json(rows.map(r => r.doc));
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/analytics/subjects', async (req, res) => {
  try {
    const { where, params } = classFilter(req.query);
    const { rows } = await analyticsPool.query(
      `SELECT doc FROM subject_summaries ${where} ORDER BY year, semester, subject_name`, params);
    res.json(rows.map(r => r.doc));
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/analytics/trends', async (req, res) => {
  try {
    const { where, params } = classFilter(req.query);
    const { rows } = await analyticsPool.query(
      `SELECT doc FROM grade_trends ${where} ORDER BY student_id, subject_name`, params);
    res.json(rows.map(r => r.doc));
  } catch (error) { res.status(500).json({ error: error.message }); }
});

// ════════════════════════════════════════════
// 관리자 전용 라우트 (master role 필요)
// ════════════════════════════════════════════

function masterOnly(req, res, next) {
  if (req.user.role !== 'master') return res.status(403).json({ message: '관리자 권한이 필요합니다.' });
  next();
}

const USER_COLUMNS = `id AS "_id", login_id, name, email, role, status, social_provider, social_id,
                      applied_at, approved_at, rejected_at`;

// ── 승인 대기 사용자 목록 ──
app.get('/api/admin/pending-users', masterOnly, async (req, res) => {
  try {
    const { status = 'pending' } = req.query;
    const { rows } = status === 'all'
      ? await pool.query(`SELECT ${USER_COLUMNS} FROM users ORDER BY applied_at DESC, id DESC`)
      : await pool.query(`SELECT ${USER_COLUMNS} FROM users WHERE status = $1 ORDER BY applied_at DESC, id DESC`, [status]);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 사용자 승인 ──
app.put('/api/admin/users/:id/approve', masterOnly, async (req, res) => {
  try {
    await pool.query(`UPDATE users SET status = 'approved', approved_at = now() WHERE id = $1`, [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ── 사용자 거절 ──
app.put('/api/admin/users/:id/reject', masterOnly, async (req, res) => {
  try {
    await pool.query(`UPDATE users SET status = 'rejected', rejected_at = now() WHERE id = $1`, [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 전체 권한 목록 조회
app.get('/api/admin/access-controls', masterOnly, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT role, collection_name, permissions, scope FROM access_controls ORDER BY role, collection_name');
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 특정 role+collection 권한 수정
app.put('/api/admin/access-controls/:role/:collection', masterOnly, async (req, res) => {
  const { role, collection } = req.params;
  const { permissions } = req.body;
  try {
    await pool.query(
      `INSERT INTO access_controls (role, collection_name, permissions) VALUES ($1, $2, $3)
       ON CONFLICT (role, collection_name) DO UPDATE SET permissions = EXCLUDED.permissions`,
      [role, collection, permissions]);
    await loadAccessControls();
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(3000, () => {
  console.log('🚀 서버가 http://localhost:3000 에서 실행 중입니다.');
});
