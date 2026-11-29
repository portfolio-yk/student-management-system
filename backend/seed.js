/**
 * seed.js — 데모용 학생 데이터 (학생 6명 + 학부모 6명)
 *
 * 전제: db/init/*.sql 로 스키마와 기본 계정(admin, teacher_kim, teacher_park)이 생성되어 있어야 한다.
 * 실행: node seed.js
 */
const bcrypt = require('bcrypt');
const { pool, withTransaction, semesterCode } = require('./db');

function gradeLevel(score) {
  if (score >= 90) return '1'; if (score >= 80) return '2'; if (score >= 70) return '3';
  if (score >= 60) return '4'; if (score >= 50) return '5'; if (score >= 40) return '6';
  if (score >= 30) return '7'; if (score >= 20) return '8'; return '9';
}

function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }

async function run() {
  const hashedPw = await bcrypt.hash('password123', 10);

  // ── 교사 IDs (db/init/03_base_data.sql) ──
  const { rows: teachers } = await pool.query('SELECT id, department FROM teachers');
  const teacherKim = teachers.find(t => t.department === '수학');
  const teacher2   = teachers.find(t => t.department === '영어');
  if (!teacherKim || !teacher2) throw new Error('기본 교사 계정이 없습니다. db/init SQL 을 먼저 실행하세요.');

  // ── 학생 데이터 정의 ──
  // 2학년 3반 (teacher_kim 담임), 1학년 2반 (teacher2 담임)
  const studentDefs = [
    { name: '이수빈', loginId: 'student_lee',   gradeYear: 2, classNum: 3, studentNum: 3 },
    { name: '최준혁', loginId: 'student_choi',  gradeYear: 2, classNum: 3, studentNum: 7 },
    { name: '정다은', loginId: 'student_jung',  gradeYear: 2, classNum: 3, studentNum: 12 },
    { name: '한지호', loginId: 'student_han',   gradeYear: 1, classNum: 2, studentNum: 5 },
    { name: '오민준', loginId: 'student_oh',    gradeYear: 1, classNum: 2, studentNum: 9 },
    { name: '윤서연', loginId: 'student_yoon',  gradeYear: 1, classNum: 2, studentNum: 14 },
  ];

  const parentDefs = [
    { name: '이현수', loginId: 'parent_lee' },
    { name: '최영철', loginId: 'parent_choi' },
    { name: '정민수', loginId: 'parent_jung' },
    { name: '한태준', loginId: 'parent_han' },
    { name: '오재영', loginId: 'parent_oh' },
    { name: '윤기탁', loginId: 'parent_yoon' },
  ];

  const subjects2 = ['국어', '수학', '영어', '과학', '사회'];
  const subjects1 = ['국어', '수학', '영어', '도덕', '체육'];

  const behaviorCategories = ['학습태도', '교우관계', '생활습관', '리더십', '봉사활동'];
  const behaviorContents = [
    '수업 중 적극적으로 발표하며 학습 참여도가 높음',
    '친구들과 원만한 관계를 유지하며 갈등 없이 지냄',
    '규칙적인 생활 습관으로 지각 없이 성실하게 등교함',
    '모둠 활동에서 리더 역할을 잘 수행하여 팀원들의 신뢰를 받음',
    '교내 봉사활동에 자발적으로 참여하는 모습이 돋보임',
    '수업 집중도가 낮아 개선이 필요함',
    '친구와 작은 마찰이 있었으나 교사 중재로 원만히 해결됨',
    '준비물을 자주 잊어버리는 경향이 있어 지도 중',
  ];

  const counselingContents = [
    { main: '학업 스트레스에 대한 상담을 진행함. 수학 과목 어려움을 호소하여 추가 학습 자료 제공하기로 함.', next: '2주 후 수학 성적 변화 확인' },
    { main: '친구 관계에서 소외감을 느낀다고 함. 적극적인 그룹 활동 참여를 권장함.', next: '담임과 주 1회 면담 진행' },
    { main: '진로에 대한 고민 상담. 이과와 문과 선택을 두고 고민 중. 적성 검사 추천함.', next: '적성 검사 결과 후 재상담' },
    { main: '가정 내 부모님과의 갈등으로 정서적 어려움 호소. 충분한 경청 후 학교 상담 교사 연계 권유.', next: '전문 상담 교사 연계 여부 확인' },
    { main: '성적 하락에 대한 우려 상담. 방과 후 학습 프로그램 참여를 안내함.', next: '방과 후 프로그램 등록 여부 확인' },
  ];

  const specialNoteCategories = ['학업', '예체능', '봉사', '진로', '리더십'];
  const specialNoteContents = [
    '수학 경시대회에서 우수한 성적을 거두어 학교 대표로 선발됨',
    '미술 전시회에 작품을 출품하여 장려상 수상',
    '학급 부회장으로서 학생회 활동에 적극 참여',
    '도서관 독서 캠프에 자발적으로 참여하여 독후감 우수상 수상',
    '이공계 진로에 관심이 높아 과학 동아리 활동 중',
  ];

  await withTransaction(async (db) => {
    const one = async (sql, params) => (await db.query(sql, params)).rows[0];

    // 과목 → 강의(course) id
    const courseIds = {};
    for (const subj of new Set([...subjects1, ...subjects2])) {
      const c = await one(
        `INSERT INTO courses (name, subject) VALUES ($1, $1)
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [subj]);
      courseIds[subj] = c.id;
    }

    for (let i = 0; i < studentDefs.length; i++) {
      const s = studentDefs[i];
      const p = parentDefs[i];

      const studentUser = await one(
        `INSERT INTO users (login_id, password, name, role) VALUES ($1, $2, $3, 'student') RETURNING id`,
        [s.loginId, hashedPw, s.name]);
      const parentUser = await one(
        `INSERT INTO users (login_id, password, name, role) VALUES ($1, $2, $3, 'parent') RETURNING id`,
        [p.loginId, hashedPw, p.name]);

      const student = await one(
        `INSERT INTO students (user_id, grade_year, class_num, student_num) VALUES ($1, $2, $3, $4) RETURNING id`,
        [studentUser.id, s.gradeYear, s.classNum, s.studentNum]);
      const parent = await one('INSERT INTO parents (user_id) VALUES ($1) RETURNING id', [parentUser.id]);
      await db.query('INSERT INTO student_parents (student_id, parent_id) VALUES ($1, $2)', [student.id, parent.id]);

      const teacherId = s.gradeYear === 2 ? teacherKim.id : teacher2.id;
      const subjects  = s.gradeYear === 2 ? subjects2 : subjects1;
      const sid = student.id;

      // ── 성적 (2025년 1,2학기) ──
      for (const semester of [1, 2]) {
        for (const subj of subjects) {
          const score = randInt(50, 100);
          await db.query(
            `INSERT INTO grades (student_id, course_id, teacher_id, semester, score, grade_level)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [sid, courseIds[subj], teacherId, semesterCode(2025, semester), score, gradeLevel(score)]);
        }
      }

      // ── 상담 (3건) ──
      for (let c = 0; c < 3; c++) {
        const cDef = counselingContents[c % counselingContents.length];
        await db.query(
          `INSERT INTO counselings (student_id, teacher_id, counseling_date, main_content, next_plan, is_shared, shared_with_parent)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [sid, teacherId, new Date(2025, randInt(2, 10), randInt(1, 28)), cDef.main, cDef.next, c === 0, c === 1]);
      }

      // ── 행동특성 (3건) ──
      for (let b = 0; b < 3; b++) {
        await db.query(
          `INSERT INTO behaviors (student_id, teacher_id, category, content, date, shared_with_parent)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [sid, teacherId, behaviorCategories[b % behaviorCategories.length],
           behaviorContents[(i + b) % behaviorContents.length],
           new Date(2025, randInt(2, 10), randInt(1, 28)), b === 0]);
      }

      // ── 수업태도 (3건) ──
      const ratings = ['매우우수', '우수', '보통', '미흡'];
      for (let a = 0; a < 3; a++) {
        const subj = subjects[a % subjects.length];
        await db.query(
          `INSERT INTO attitudes (student_id, teacher_id, subject_name, rating, content, date, shared_with_parent)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [sid, teacherId, subj, ratings[randInt(0, 2)], `${subj} 수업 시간 태도 관찰 기록.`,
           new Date(2025, randInt(2, 10), randInt(1, 28)), a === 0]);
      }

      // ── 출결 (5건) ──
      const statuses = ['결석', '지각', '조퇴', '결과'];
      const reasons = ['질병', '가정사', '기타', ''];
      for (let att = 0; att < 5; att++) {
        await db.query(
          `INSERT INTO attendances (student_id, teacher_id, date, status, reason) VALUES ($1, $2, $3, $4, $5)`,
          [sid, teacherId, new Date(2025, randInt(2, 10), randInt(1, 28)), statuses[randInt(0, 3)], reasons[randInt(0, 3)]]);
      }

      // ── 특기사항 (2학기치) ──
      for (const semester of [1, 2]) {
        for (const n of [0, 1]) {
          await db.query(
            `INSERT INTO special_notes (student_id, teacher_id, category, content, semester) VALUES ($1, $2, $3, $4, $5)`,
            [sid, teacherId, specialNoteCategories[(i + n) % specialNoteCategories.length],
             specialNoteContents[(i + n) % specialNoteContents.length], semesterCode(2025, semester)]);
        }
      }

      console.log(`✅ ${s.name} 완료`);
    }
  });

  console.log('\n📊 최종 현황:');
  for (const t of ['students', 'grades', 'counselings', 'behaviors', 'attitudes', 'attendances', 'special_notes']) {
    const { rows } = await pool.query(`SELECT count(*) FROM ${t}`);
    console.log(`  ${t}: ${rows[0].count}건`);
  }
  await pool.end();
}

run().catch(e => { console.error(e); process.exit(1); });
