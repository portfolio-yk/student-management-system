/**
 * analytics_build.js
 *
 * 운영 DB(student_management)의 데이터를 집계하여 분석 DB(student_analytics)를 재구축한다.
 * 실행: node analytics_build.js
 */
const { pool, analyticsPool } = require('./db');
const { buildAll } = require('./analyticsService');

async function run() {
  console.log('\n📊 Analytics DB 구축 시작 (student_management → student_analytics)\n');
  await buildAll();

  console.log('\n🎉 Analytics DB 구축 완료\n');
  for (const t of ['student_summaries', 'subject_summaries', 'class_summaries', 'grade_trends']) {
    const { rows } = await analyticsPool.query(`SELECT count(*) FROM ${t}`);
    console.log(`   ${t.padEnd(24)} ${rows[0].count}건`);
  }
  await pool.end();
  await analyticsPool.end();
}

run().catch(e => { console.error('❌ 오류:', e.message); process.exit(1); });
