/**
 * kafkaConsumer.js
 *
 * 운영 DB 쓰기 이벤트를 수신해 분석 DB(student_analytics)를 증분 업데이트한다.
 *
 * 토픽 → 업데이트 대상:
 *   grade-updated         → student_summaries, grade_trends, subject_summaries, class_summaries
 *   attendance-updated    → student_summaries, class_summaries
 *   counseling-updated    → student_summaries
 *   feedback-updated      → student_summaries
 *   behavior-updated      → student_summaries
 *   attitude-updated      → student_summaries
 *   special-notes-updated → student_summaries
 *
 * 실행: node kafkaConsumer.js
 */
const { pool, semesterCode } = require('./db');
const { kafka } = require('./kafka');
const {
  rebuildStudentSummary, rebuildGradeTrend, rebuildSubjectSummaries, rebuildClassSummary,
} = require('./analyticsService');

const TOPICS = [
  'grade-updated', 'attendance-updated', 'counseling-updated', 'feedback-updated',
  'behavior-updated', 'attitude-updated', 'special-notes-updated',
];

async function getClass(studentId) {
  const { rows } = await pool.query('SELECT grade_year, class_num FROM students WHERE id = $1', [studentId]);
  return rows[0] || null;
}

async function handleGradeUpdated({ student_id, year, semester }) {
  await rebuildStudentSummary(student_id);
  await rebuildGradeTrend(student_id);
  const cls = await getClass(student_id);
  if (cls) {
    await rebuildSubjectSummaries(cls.grade_year, cls.class_num, semesterCode(year, semester));
    await rebuildClassSummary(cls.grade_year, cls.class_num);
  }
}

async function handleAttendanceUpdated({ student_id }) {
  await rebuildStudentSummary(student_id);
  const cls = await getClass(student_id);
  if (cls) await rebuildClassSummary(cls.grade_year, cls.class_num);
}

async function run() {
  await pool.query('SELECT 1');
  console.log('✅ PostgreSQL 연결 성공');

  const consumer = kafka.consumer({ groupId: 'analytics-consumers' });
  await consumer.connect();
  console.log('✅ Kafka 컨슈머 연결 성공');
  await consumer.subscribe({ topics: TOPICS, fromBeginning: false });

  await consumer.run({
    eachMessage: async ({ topic, message }) => {
      const payload = JSON.parse(message.value.toString());
      try {
        switch (topic) {
          case 'grade-updated':      await handleGradeUpdated(payload);      break;
          case 'attendance-updated': await handleAttendanceUpdated(payload); break;
          default:                   await rebuildStudentSummary(payload.student_id);
        }
        console.log(`📊 [${topic}] student=${payload.student_id}`);
      } catch (e) {
        console.error(`❌ [${topic}] 처리 오류:`, e.message);
      }
    },
  });
}

run().catch(e => { console.error('❌ 컨슈머 시작 실패:', e.message); process.exit(1); });
