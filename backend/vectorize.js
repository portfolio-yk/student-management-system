/**
 * vectorize.js
 *
 * 텍스트 데이터만 Gemini로 임베딩 → Qdrant에 저장
 * 숫자 데이터(성적, 출결 등)는 analytics DB에서 직접 쿼리
 *
 * 저장 대상:
 *   counseling_vectors - 상담 내용 텍스트
 *   feedback_vectors   - 피드백 내용 텍스트
 *
 * 실행: node vectorize.js
 */

require('dotenv').config();
const { pool } = require('./db');
const { QdrantClient } = require('@qdrant/js-client-rest');

const VECTOR_SIZE = 3072;
const qdrant = new QdrantClient({ url: process.env.QDRANT_URL || 'http://localhost:6333' });

async function embed(text) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${process.env.GEMINI_API_KEY}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: { parts: [{ text }] } }) }
  );
  if (!res.ok) throw new Error(`임베딩 오류: ${res.status} ${await res.text()}`);
  return (await res.json()).embedding.values;
}

async function resetCollection(name) {
  const { collections } = await qdrant.getCollections();
  if (collections.some(c => c.name === name)) await qdrant.deleteCollection(name);
  await qdrant.createCollection(name, { vectors: { size: VECTOR_SIZE, distance: 'Cosine' } });
  console.log(`  컬렉션 초기화: ${name}`);
}

// ── 1. 상담 벡터화 ───────────────────────────────────────────
async function vectorizeCounselings() {
  await resetCollection('counseling_vectors');

  const { rows: counselings } = await pool.query(
    `SELECT c.id, c.counseling_date, c.main_content, c.next_plan,
            u.name AS student_name, s.grade_year, s.class_num
       FROM counselings c
       JOIN students s ON s.id = c.student_id
       JOIN users u ON u.id = s.user_id
      ORDER BY c.id`);

  const points = [];
  for (let i = 0; i < counselings.length; i++) {
    const c = counselings[i];
    // 상담 내용 텍스트만 임베딩 (이름·날짜는 payload에 저장)
    const text = [c.main_content, c.next_plan].filter(Boolean).join(' ');

    points.push({
      id: c.id,
      vector: await embed(text),
      payload: {
        student_name:    c.student_name,
        grade_year:      c.grade_year,
        class_num:       c.class_num,
        counseling_date: c.counseling_date,
        main_content:    c.main_content,
        next_plan:       c.next_plan || '',
      },
    });
    process.stdout.write(`\r  상담 임베딩: ${i + 1}/${counselings.length}`);
  }

  if (points.length) await qdrant.upsert('counseling_vectors', { wait: true, points });
  console.log(`\n  ✅ counseling_vectors: ${points.length}건`);
}

// ── 2. 피드백 벡터화 ─────────────────────────────────────────
async function vectorizeFeedbacks() {
  await resetCollection('feedback_vectors');

  const { rows: feedbacks } = await pool.query(
    `SELECT f.id, f.category, f.content, f.created_at,
            u.name AS student_name, s.grade_year, s.class_num
       FROM feedbacks f
       JOIN students s ON s.id = f.student_id
       JOIN users u ON u.id = s.user_id
      ORDER BY f.id`);

  const points = [];
  for (let i = 0; i < feedbacks.length; i++) {
    const f = feedbacks[i];
    // 피드백 내용 텍스트만 임베딩
    const text = f.content;

    points.push({
      id: f.id,
      vector: await embed(text),
      payload: {
        student_name: f.student_name,
        grade_year:   f.grade_year,
        class_num:    f.class_num,
        category:     f.category,
        content:      f.content,
        created_at:   f.created_at,
      },
    });
    process.stdout.write(`\r  피드백 임베딩: ${i + 1}/${feedbacks.length}`);
  }

  if (points.length) await qdrant.upsert('feedback_vectors', { wait: true, points });
  console.log(`\n  ✅ feedback_vectors: ${points.length}건`);
}

// ── main ────────────────────────────────────────────────────
async function run() {
  console.log('\n🔢 벡터화 시작 (텍스트 데이터만)\n');
  await vectorizeCounselings();
  await vectorizeFeedbacks();

  console.log('\n🎉 Qdrant 적재 완료');
  for (const col of ['counseling_vectors', 'feedback_vectors']) {
    const info = await qdrant.getCollection(col);
    console.log(`  ${col}: ${info.vectors_count}건`);
  }

  await pool.end();
}

run().catch(e => { console.error('\n❌', e.message); process.exit(1); });
