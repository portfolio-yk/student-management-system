/**
 * analyticsService.js
 *
 * 운영 DB(student_management)를 집계해 분석 DB(student_analytics)를 갱신한다.
 * analytics_build.js(전체 재구축)와 kafkaConsumer.js(증분 갱신)가 공통으로 사용한다.
 *
 *   student_summaries  - 학생별 종합 학습 현황
 *   subject_summaries  - 과목별 반 통계 (학년/반/학기 단위)
 *   class_summaries    - 반 전체 종합 현황 (학년/반 단위)
 *   grade_trends       - 학생별 과목 성적 추이
 */
const { pool, analyticsPool, splitSemester } = require('./db');

function round1(n) { return Math.round(n * 10) / 10; }

function countStatuses(records) {
  const c = { absence: 0, late: 0, early_leave: 0, leave: 0, total: records.length };
  for (const r of records) {
    if      (r.status === '결석') c.absence++;
    else if (r.status === '지각') c.late++;
    else if (r.status === '조퇴') c.early_leave++;
    else if (r.status === '결과') c.leave++;
  }
  return c;
}

/** 위험도 점수 (0~10): 성적 낮음 + 결석 많음 + 상담 多 = 관찰 필요 학생 */
function calcRiskScore(latestAvg, absenceCount, lateCount, counselingCount) {
  let score = 0;
  if      (latestAvg < 50) score += 3;
  else if (latestAvg < 65) score += 2;
  else if (latestAvg < 75) score += 1;
  if      (absenceCount >= 5) score += 3;
  else if (absenceCount >= 3) score += 2;
  else if (absenceCount >= 1) score += 1;
  if      (lateCount >= 5) score += 2;
  else if (lateCount >= 3) score += 1;
  if (counselingCount >= 4) score += 1;
  return score;
}

function countBy(rows, key) {
  const m = {};
  for (const r of rows) m[r[key]] = (m[r[key]] || 0) + 1;
  return m;
}

async function getStudent(studentId) {
  const { rows } = await pool.query(
    `SELECT s.id, s.grade_year, s.class_num, s.student_num, u.name
       FROM students s JOIN users u ON u.id = s.user_id WHERE s.id = $1`, [studentId]);
  return rows[0] || null;
}

async function getGrades(studentId) {
  const { rows } = await pool.query(
    `SELECT g.semester AS code, g.score, g.grade_level, c.name AS subject_name
       FROM grades g JOIN courses c ON c.id = g.course_id
      WHERE g.student_id = $1`, [studentId]);
  return rows.map(r => ({ ...splitSemester(r.code), score: r.score, grade_level: r.grade_level, subject_name: r.subject_name }));
}

// ─── student_summaries ─────────────────────────────────────────────────────

async function rebuildStudentSummary(studentId) {
  const student = await getStudent(studentId);
  if (!student) return;
  const sid = student.id;
  const grades = await getGrades(sid);

  const bySemester = {};
  for (const g of grades) {
    const key = `${g.year}_${g.semester}`;
    if (!bySemester[key]) bySemester[key] = { year: g.year, semester: g.semester, items: [] };
    bySemester[key].items.push({ subject_name: g.subject_name, score: g.score, grade_level: g.grade_level });
  }
  const semesterStats = Object.values(bySemester).map(s => {
    const scores = s.items.map(x => x.score);
    const total  = scores.reduce((a, b) => a + b, 0);
    const sorted = [...s.items].sort((a, b) => b.score - a.score);
    return {
      year: s.year, semester: s.semester,
      avg_score:     round1(total / scores.length),
      total_score:   Math.round(total),
      subject_count: scores.length,
      top_subject:   sorted[0]?.subject_name ?? null,
      weak_subject:  sorted[sorted.length - 1]?.subject_name ?? null,
      subjects:      s.items,
    };
  }).sort((a, b) => b.year - a.year || b.semester - a.semester);

  const allScores  = grades.map(g => g.score);
  const overallAvg = allScores.length ? allScores.reduce((a, b) => a + b, 0) / allScores.length : 0;
  const latest     = semesterStats[0] ?? null;

  const subjectMap = {};
  for (const g of grades) (subjectMap[g.subject_name] ||= []).push(g.score);
  const subjectAvgs = Object.entries(subjectMap).map(([name, arr]) => ({
    subject_name: name,
    avg_score:    round1(arr.reduce((a, b) => a + b, 0) / arr.length),
  })).sort((a, b) => b.avg_score - a.avg_score);

  const q = (sql) => pool.query(sql, [sid]).then(r => r.rows);
  const [attendances, counselings, feedbacks, behaviors, attitudes, specialNotes] = await Promise.all([
    q('SELECT status FROM attendances WHERE student_id = $1'),
    q('SELECT counseling_date FROM counselings WHERE student_id = $1 ORDER BY counseling_date DESC'),
    q('SELECT category FROM feedbacks WHERE student_id = $1'),
    q('SELECT category FROM behaviors WHERE student_id = $1'),
    q('SELECT rating FROM attitudes WHERE student_id = $1'),
    q('SELECT category FROM special_notes WHERE student_id = $1'),
  ]);

  const attendance = countStatuses(attendances);
  const attitudeByRating = { 매우우수: 0, 우수: 0, 보통: 0, 미흡: 0 };
  for (const a of attitudes) if (a.rating in attitudeByRating) attitudeByRating[a.rating]++;

  const riskScore = calcRiskScore(latest?.avg_score ?? 0, attendance.absence, attendance.late, counselings.length);
  const riskLevel = riskScore >= 5 ? 'high' : riskScore >= 3 ? 'medium' : 'low';

  const doc = {
    student_id:  sid,
    name:        student.name,
    grade_year:  student.grade_year,
    class_num:   student.class_num,
    student_num: student.student_num,

    overall_avg:     round1(overallAvg),
    latest_avg:      latest?.avg_score ?? null,
    latest_year:     latest?.year      ?? null,
    latest_semester: latest?.semester  ?? null,
    top_subject:     subjectAvgs[0]?.subject_name ?? null,
    weak_subject:    subjectAvgs[subjectAvgs.length - 1]?.subject_name ?? null,
    subject_avgs:    subjectAvgs,
    semester_stats:  semesterStats,

    attendance,
    counseling_count:       counselings.length,
    latest_counseling_date: counselings[0]?.counseling_date ?? null,

    feedback_count:       feedbacks.length,
    feedback_by_category: countBy(feedbacks, 'category'),
    behavior_count:       behaviors.length,
    behavior_by_category: countBy(behaviors, 'category'),
    attitude_by_rating:   attitudeByRating,
    special_note_count:   specialNotes.length,
    special_by_category:  countBy(specialNotes, 'category'),

    risk_score: riskScore,
    risk_level: riskLevel,
    updated_at: new Date(),
  };

  await analyticsPool.query(
    `INSERT INTO student_summaries
       (student_id, name, grade_year, class_num, overall_avg, latest_avg, absence, late,
        counseling_count, risk_score, risk_level, doc, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, now())
     ON CONFLICT (student_id) DO UPDATE SET
       name = EXCLUDED.name, grade_year = EXCLUDED.grade_year, class_num = EXCLUDED.class_num,
       overall_avg = EXCLUDED.overall_avg, latest_avg = EXCLUDED.latest_avg,
       absence = EXCLUDED.absence, late = EXCLUDED.late, counseling_count = EXCLUDED.counseling_count,
       risk_score = EXCLUDED.risk_score, risk_level = EXCLUDED.risk_level,
       doc = EXCLUDED.doc, updated_at = now()`,
    [sid, student.name, student.grade_year, student.class_num, doc.overall_avg, doc.latest_avg,
     attendance.absence, attendance.late, counselings.length, riskScore, riskLevel, doc],
  );
}

// ─── grade_trends ──────────────────────────────────────────────────────────

async function rebuildGradeTrend(studentId) {
  const student = await getStudent(studentId);
  if (!student) return;
  const grades = await getGrades(student.id);

  const subjectMap = {};
  for (const g of grades) {
    (subjectMap[g.subject_name] ||= []).push({
      year: g.year, semester: g.semester, score: g.score, grade_level: g.grade_level,
    });
  }

  for (const [subject_name, points] of Object.entries(subjectMap)) {
    const sorted = points.sort((a, b) => a.year - b.year || a.semester - b.semester);
    let trend = 'stable';
    let delta = null;
    if (sorted.length >= 2) {
      delta = round1(sorted[sorted.length - 1].score - sorted[0].score);
      if      (delta >=  10) trend = 'improving';
      else if (delta <= -10) trend = 'declining';
    }
    const latestScore = sorted[sorted.length - 1]?.score ?? null;
    const doc = {
      student_id: student.id, name: student.name,
      grade_year: student.grade_year, class_num: student.class_num,
      subject_name, points: sorted, trend,
      latest_score: latestScore, score_delta: delta, updated_at: new Date(),
    };
    await analyticsPool.query(
      `INSERT INTO grade_trends
         (student_id, subject_name, name, grade_year, class_num, trend, score_delta, latest_score, doc, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, now())
       ON CONFLICT (student_id, subject_name) DO UPDATE SET
         name = EXCLUDED.name, grade_year = EXCLUDED.grade_year, class_num = EXCLUDED.class_num,
         trend = EXCLUDED.trend, score_delta = EXCLUDED.score_delta, latest_score = EXCLUDED.latest_score,
         doc = EXCLUDED.doc, updated_at = now()`,
      [student.id, subject_name, student.name, student.grade_year, student.class_num,
       trend, delta, latestScore, doc],
    );
  }
}

// ─── subject_summaries ─────────────────────────────────────────────────────

/** 학년/반 단위 과목 통계. semesterCodeFilter 를 주면 해당 학기만 갱신한다. */
async function rebuildSubjectSummaries(gradeYear, classNum, semesterCodeFilter = null) {
  const params = [gradeYear, classNum];
  let semCond = '';
  if (semesterCodeFilter) { params.push(semesterCodeFilter); semCond = 'AND g.semester = $3'; }

  const { rows } = await pool.query(
    `SELECT g.semester AS code, c.name AS subject_name,
            array_agg(g.score) AS scores, array_agg(g.grade_level) AS grade_levels
       FROM grades g
       JOIN students s ON s.id = g.student_id
       JOIN courses  c ON c.id = g.course_id
      WHERE s.grade_year = $1 AND s.class_num = $2 ${semCond}
      GROUP BY g.semester, c.name`, params);

  for (const r of rows) {
    const scores = r.scores.map(Number);
    const { year, semester } = splitSemester(r.code);
    const avg      = scores.reduce((a, b) => a + b, 0) / scores.length;
    const variance = scores.reduce((acc, s) => acc + (s - avg) ** 2, 0) / scores.length;
    const max      = Math.max(...scores);
    const min      = Math.min(...scores);
    const gradeDist = {};
    for (const g of r.grade_levels) gradeDist[g] = (gradeDist[g] || 0) + 1;
    const belowBasic = scores.filter(s => s < 60).length;

    const doc = {
      subject_name: r.subject_name, grade_year: gradeYear, class_num: classNum, year, semester,
      avg_score: round1(avg), max_score: max, min_score: min, range: max - min,
      std_dev: round1(Math.sqrt(variance)), student_count: scores.length,
      grade_distribution: gradeDist,
      below_basic_count: belowBasic,
      below_basic_rate:  round1((belowBasic / scores.length) * 100),
      updated_at: new Date(),
    };
    await analyticsPool.query(
      `INSERT INTO subject_summaries (grade_year, class_num, year, semester, subject_name, doc, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6, now())
       ON CONFLICT (grade_year, class_num, year, semester, subject_name)
       DO UPDATE SET doc = EXCLUDED.doc, updated_at = now()`,
      [gradeYear, classNum, year, semester, r.subject_name, doc],
    );
  }
}

// ─── class_summaries ───────────────────────────────────────────────────────

async function rebuildClassSummary(gradeYear, classNum) {
  const p = [gradeYear, classNum];
  const inClass = 'student_id IN (SELECT id FROM students WHERE grade_year = $1 AND class_num = $2)';

  const [{ rows: [{ count: studentCount }] }, { rows: groups }, { rows: attendances },
         { rows: [{ count: counselingCount }] }, { rows: [{ count: feedbackCount }] }, { rows: risk }] =
    await Promise.all([
      pool.query('SELECT count(*) FROM students WHERE grade_year = $1 AND class_num = $2', p),
      pool.query(
        `SELECT g.semester AS code, c.name AS subject_name, avg(g.score) AS avg_score,
                max(g.score) AS max_score, min(g.score) AS min_score, count(*) AS student_count
           FROM grades g JOIN courses c ON c.id = g.course_id
          WHERE g.${inClass}
          GROUP BY g.semester, c.name`, p),
      pool.query(`SELECT status FROM attendances WHERE ${inClass}`, p),
      pool.query(`SELECT count(*) FROM counselings WHERE ${inClass}`, p),
      pool.query(`SELECT count(*) FROM feedbacks WHERE ${inClass}`, p),
      analyticsPool.query(
        `SELECT student_id, name, risk_level, risk_score, latest_avg
           FROM student_summaries
          WHERE grade_year = $1 AND class_num = $2 AND risk_level IN ('high','medium')
          ORDER BY risk_score DESC`, p),
    ]);

  const semMap = {};
  for (const g of groups) {
    const { year, semester } = splitSemester(g.code);
    const key = `${year}_${semester}`;
    if (!semMap[key]) semMap[key] = { year, semester, subjects: [] };
    semMap[key].subjects.push({
      subject_name: g.subject_name, avg_score: round1(g.avg_score),
      max_score: g.max_score, min_score: g.min_score, student_count: g.student_count,
    });
  }
  const semesterStats = Object.values(semMap).map(s => {
    const avgs   = s.subjects.map(x => x.avg_score);
    const sorted = [...s.subjects].sort((a, b) => b.avg_score - a.avg_score);
    return {
      year: s.year, semester: s.semester,
      overall_avg:   round1(avgs.length ? avgs.reduce((a, b) => a + b, 0) / avgs.length : 0),
      best_subject:  sorted[0]?.subject_name ?? null,
      worst_subject: sorted[sorted.length - 1]?.subject_name ?? null,
      subject_avgs:  sorted,
    };
  }).sort((a, b) => b.year - a.year || b.semester - a.semester);

  const doc = {
    grade_year: gradeYear, class_num: classNum,
    student_count: studentCount,
    semester_stats: semesterStats,
    latest_overall_avg: semesterStats[0]?.overall_avg ?? null,
    attendance: countStatuses(attendances),
    counseling_count: counselingCount,
    feedback_count: feedbackCount,
    risk_students: risk,
    updated_at: new Date(),
  };
  await analyticsPool.query(
    `INSERT INTO class_summaries (grade_year, class_num, doc, updated_at) VALUES ($1,$2,$3, now())
     ON CONFLICT (grade_year, class_num) DO UPDATE SET doc = EXCLUDED.doc, updated_at = now()`,
    [gradeYear, classNum, doc],
  );
}

// ─── 전체 재구축 ───────────────────────────────────────────────────────────

async function buildAll({ log = console.log } = {}) {
  await analyticsPool.query('TRUNCATE student_summaries, subject_summaries, class_summaries, grade_trends');

  const { rows: students } = await pool.query('SELECT id FROM students ORDER BY id');
  for (const s of students) {
    await rebuildStudentSummary(s.id);
    await rebuildGradeTrend(s.id);
  }
  log(`  ✅ student_summaries / grade_trends: 학생 ${students.length}명`);

  // class_summaries 는 student_summaries 의 위험 학생 목록을 사용하므로 마지막에 만든다.
  const { rows: classes } = await pool.query(
    'SELECT DISTINCT grade_year, class_num FROM students ORDER BY grade_year, class_num');
  for (const c of classes) {
    await rebuildSubjectSummaries(c.grade_year, c.class_num);
    await rebuildClassSummary(c.grade_year, c.class_num);
  }
  log(`  ✅ subject_summaries / class_summaries: ${classes.length}개 반`);
}

module.exports = {
  rebuildStudentSummary, rebuildGradeTrend, rebuildSubjectSummaries, rebuildClassSummary, buildAll,
};
