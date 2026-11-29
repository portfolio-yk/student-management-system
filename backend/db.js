/**
 * db.js — PostgreSQL 커넥션 풀
 *
 *   pool          : 운영 DB (student_management)
 *   analyticsPool : 분석 DB (student_analytics)
 *
 * 커넥션 풀 크기는 node-postgres 기본값(max: 10)을 그대로 사용한다.
 * 동시에 실행될 수 있는 쿼리는 최대 10개이고, 나머지 요청은 커넥션이 반환될 때까지 대기한다.
 */
require('dotenv').config();
const { Pool, types } = require('pg');

// NUMERIC(1700) → number, BIGINT(20) → number (id·count 범위는 2^53 이하)
types.setTypeParser(1700, v => (v === null ? null : parseFloat(v)));
types.setTypeParser(20,   v => (v === null ? null : parseInt(v, 10)));

const base = {
  host:     process.env.PGHOST     || '127.0.0.1',
  port:     parseInt(process.env.PGPORT || '5432', 10),
  user:     process.env.PGUSER     || 'postgres',
  password: process.env.PGPASSWORD || 'postgres',
};

const pool = new Pool({ ...base, database: process.env.PGDATABASE || 'student_management' });
const analyticsPool = new Pool({ ...base, database: process.env.PGANALYTICS_DATABASE || 'student_analytics' });

pool.on('error', e => console.error('PostgreSQL 풀 오류:', e.message));
analyticsPool.on('error', e => console.error('PostgreSQL(분석) 풀 오류:', e.message));

/** 트랜잭션 헬퍼 */
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => null);
    throw e;
  } finally {
    client.release();
  }
}

// 학기 코드: 연도 * 10 + 학기 (20241 = 2024년 1학기)
const semesterCode  = (year, semester) => Number(year) * 10 + Number(semester);
const splitSemester = code => ({ year: Math.floor(code / 10), semester: code % 10 });

module.exports = { pool, analyticsPool, withTransaction, semesterCode, splitSemester };
