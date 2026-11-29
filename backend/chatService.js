/**
 * chatService.js — 의도 분류 기반 RAG 챗봇
 *
 * 흐름:
 *   질문 → 의도 분류 (Gemini)
 *     RANKING          → analytics DB 정렬 쿼리
 *     FILTER           → analytics DB 조건 쿼리
 *     STUDENT_DETAIL   → 학생 상세 + Qdrant 상담 검색
 *     TREND            → grade_trends 쿼리
 *     CLASS_OVERVIEW   → class_summaries 쿼리
 *     COUNSELING_SEARCH→ Qdrant 벡터 검색
 *     GENERAL          → Qdrant 벡터 검색 (fallback)
 *   → Gemini 답변 생성
 */

require('dotenv').config();

// Node 16: Web API 전역 등록 (@qdrant/js-client-rest 요구사항)
if (typeof ReadableStream === 'undefined') {
  const { ReadableStream, TransformStream, WritableStream } = require('stream/web');
  global.ReadableStream  = ReadableStream;
  global.TransformStream = TransformStream;
  global.WritableStream  = WritableStream;
}
if (typeof Headers === 'undefined') {
  const { Headers, Request, Response, FormData } = require('undici');
  global.Headers  = Headers;
  global.Request  = Request;
  global.Response = Response;
  global.FormData = FormData;
}
if (typeof global.fetch === 'undefined') {
  global.fetch = require('node-fetch');
}

const fetch = require('node-fetch');
const { analyticsPool } = require('./db');
const { QdrantClient } = require('@qdrant/js-client-rest');

const qdrant = new QdrantClient({ url: process.env.QDRANT_URL || 'http://localhost:6333' });
const KEY    = process.env.GEMINI_API_KEY;

const q = (sql, params = []) => analyticsPool.query(sql, params).then(r => r.rows);

// ── Gemini 공통 호출 (503 시 자동 재시도) ────────────────────
const MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.0-flash-lite'];

async function generate(contents, systemInstruction) {
  const body = {
    contents,
    ...(systemInstruction && { systemInstruction: { parts: [{ text: systemInstruction }] } }),
  };

  for (const model of MODELS) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${KEY}`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      );
      if (res.ok) {
        const data = await res.json();
        return data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      }
      const errBody = await res.text().catch(() => '');
      console.error(`[Gemini] ${model} attempt${attempt} → HTTP ${res.status}: ${errBody}`);
      if (res.status === 503 || res.status === 429) {
        await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
        continue;
      }
      break;
    }
  }
  throw new Error('Gemini API 요청 실패');
}

async function embed(text) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${KEY}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: { parts: [{ text }] } }) }
  );
  if (!res.ok) throw new Error(`임베딩 오류: ${res.status}`);
  return (await res.json()).embedding.values;
}

// ── 의도 분류 ────────────────────────────────────────────────
async function classifyIntent(question) {
  const prompt = `다음 질문을 분석해 JSON만 반환하세요. 다른 텍스트 없이 JSON만.

intent 종류:
- RANKING: 가장 높은/낮은/많은/적은 학생 찾기
- FILTER: 조건에 맞는 학생 목록 (결석 N회 이상, 위험도 높은 등)
- STUDENT_DETAIL: 특정 학생 상세 정보
- COUNSELING_SEARCH: 상담 내용/사례 검색
- TREND: 성적 추이 (오른/떨어진/향상/하락)
- CLASS_OVERVIEW: 반 전체 현황/통계
- GENERAL: 기타

추출 필드:
- student_name: 학생 이름 (있으면)
- subject: 과목명 (수학/국어/영어/과학/사회/도덕/체육 중 하나, 있으면)
- metric: score(점수) | absence(결석) | counseling(상담건수) | risk(위험도)
- direction: desc(높은/많은) | asc(낮은/적은) | improving(향상) | declining(하락)
- condition: 조건 설명 (있으면)

예시:
"수학 성적이 가장 높은 학생은?" → {"intent":"RANKING","subject":"수학","metric":"score","direction":"desc"}
"이수빈 학생 현황 알려줘" → {"intent":"STUDENT_DETAIL","student_name":"이수빈"}
"결석이 많은 학생 목록" → {"intent":"RANKING","metric":"absence","direction":"desc"}
"위험도 높은 학생" → {"intent":"FILTER","condition":"위험"}
"가정 문제 상담 사례 찾아줘" → {"intent":"COUNSELING_SEARCH"}
"성적이 오른 학생" → {"intent":"TREND","direction":"improving"}
"2학년 3반 전체 현황" → {"intent":"CLASS_OVERVIEW"}

질문: "${question}"
JSON:`;

  const raw = await generate([{ role: 'user', parts: [{ text: prompt }] }]);
  try {
    return JSON.parse(raw.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim());
  } catch {
    return { intent: 'GENERAL' };
  }
}

// ── 핸들러: RANKING ──────────────────────────────────────────
async function handleRanking({ subject, metric = 'score', direction = 'desc' }) {
  const order = direction === 'asc' ? 'ASC' : 'DESC';

  if (subject) {
    const rows = await q(
      `SELECT ss.name, ss.grade_year, ss.class_num, (sa->>'avg_score')::numeric AS avg_score
         FROM student_summaries ss, jsonb_array_elements(ss.doc->'subject_avgs') sa
        WHERE sa->>'subject_name' = $1
        ORDER BY avg_score ${order}
        LIMIT 5`, [subject]);
    if (!rows.length) return '데이터가 없습니다.';
    return rows.map((s, i) =>
      `${i + 1}. ${s.name} (${s.grade_year}학년 ${s.class_num}반) | ${subject} ${s.avg_score}점`
    ).join('\n');
  }

  const sortColumn = metric === 'absence'    ? 'absence'
                   : metric === 'counseling' ? 'counseling_count'
                   : 'latest_avg';

  const rows = await q(
    `SELECT name, grade_year, class_num, latest_avg, absence, counseling_count, risk_level
       FROM student_summaries
      ORDER BY ${sortColumn} ${order} NULLS LAST
      LIMIT 5`);

  if (!rows.length) return '데이터가 없습니다.';
  return rows.map((s, i) => {
    const val = metric === 'absence'    ? `결석 ${s.absence}회`
              : metric === 'counseling' ? `상담 ${s.counseling_count}건`
              : `평균 ${s.latest_avg}점`;
    return `${i + 1}. ${s.name} (${s.grade_year}학년 ${s.class_num}반) | ${val} | 위험도 ${s.risk_level}`;
  }).join('\n');
}

// ── 핸들러: FILTER ───────────────────────────────────────────
async function handleFilter({ condition = '' }) {
  let where;
  if (condition.includes('위험') || condition.includes('risk')) where = `risk_level IN ('high', 'medium')`;
  else if (condition.includes('결석'))                          where = 'absence >= 2';
  else if (condition.includes('상담'))                          where = 'counseling_count >= 3';
  else if (condition.includes('지각'))                          where = 'late >= 3';
  else                                                          where = `risk_level <> 'low'`;

  const rows = await q(
    `SELECT name, grade_year, class_num, latest_avg, absence, risk_level
       FROM student_summaries WHERE ${where} ORDER BY risk_score DESC LIMIT 50`);

  if (!rows.length) return '조건에 해당하는 학생이 없습니다.';
  return rows.map(s =>
    `${s.name} (${s.grade_year}학년 ${s.class_num}반) | 평균 ${s.latest_avg}점 | 결석 ${s.absence}회 | 위험도 ${s.risk_level}`
  ).join('\n');
}

// ── 핸들러: STUDENT_DETAIL ───────────────────────────────────
async function handleStudentDetail({ student_name = '' }, question) {
  const [row] = await q(
    `SELECT doc FROM student_summaries WHERE name ILIKE '%' || $1 || '%' ORDER BY student_id LIMIT 1`,
    [student_name]);
  if (!row) return `${student_name} 학생을 찾을 수 없습니다.`;
  const student = row.doc;

  const trends = await q(
    'SELECT subject_name, trend, score_delta FROM grade_trends WHERE student_id = $1', [student.student_id]);

  let counselingText = '';
  try {
    const vector = await embed(question);
    const results = await qdrant.search('counseling_vectors', {
      vector, limit: 3, with_payload: true,
      filter: { must: [{ key: 'student_name', match: { value: student.name } }] },
    });
    if (results.length) {
      counselingText = '\n최근 상담:\n' + results.map(r =>
        `- ${new Date(r.payload.counseling_date).toLocaleDateString('ko-KR')}: ${r.payload.main_content}`
      ).join('\n');
    }
  } catch { /* Qdrant 없으면 skip */ }

  const trendText = trends.length
    ? '과목별 추이: ' + trends.map(t =>
        `${t.subject_name} ${t.trend === 'improving' ? '↑' : t.trend === 'declining' ? '↓' : '→'} (${t.score_delta > 0 ? '+' : ''}${t.score_delta ?? '?'}점)`
      ).join(', ')
    : '';

  return [
    `[${student.name}] ${student.grade_year}학년 ${student.class_num}반`,
    `전체평균 ${student.overall_avg}점 | 최근평균 ${student.latest_avg}점`,
    `강점과목: ${student.top_subject} | 취약과목: ${student.weak_subject}`,
    `결석 ${student.attendance?.absence ?? 0}회 | 지각 ${student.attendance?.late ?? 0}회 | 상담 ${student.counseling_count}건`,
    `위험도: ${student.risk_level} (점수: ${student.risk_score})`,
    trendText,
    counselingText,
  ].filter(Boolean).join('\n');
}

// ── 핸들러: TREND ────────────────────────────────────────────
async function handleTrend({ direction = 'improving', subject }) {
  const trend = (direction === 'improving' || direction.includes('오른') || direction.includes('향상'))
    ? 'improving' : 'declining';

  const params = [trend];
  let subjectCond = '';
  if (subject) { params.push(subject); subjectCond = 'AND subject_name = $2'; }

  const rows = await q(
    `SELECT name, subject_name, score_delta, latest_score FROM grade_trends
      WHERE trend = $1 ${subjectCond}
      ORDER BY score_delta ${trend === 'improving' ? 'DESC' : 'ASC'}
      LIMIT 50`, params);

  if (!rows.length) return '해당하는 성적 추이 데이터가 없습니다.';
  return rows.map(t =>
    `${t.name} - ${t.subject_name}: ${t.score_delta > 0 ? '+' : ''}${t.score_delta}점 (최근 ${t.latest_score}점)`
  ).join('\n');
}

// ── 핸들러: CLASS_OVERVIEW ───────────────────────────────────
async function handleClassOverview() {
  const rows = await q('SELECT doc FROM class_summaries ORDER BY grade_year, class_num');

  return rows.map(({ doc: c }) => {
    const latest = c.semester_stats?.[0];
    const riskNames = (c.risk_students ?? []).map(s => s.name).join(', ');
    return [
      `[${c.grade_year}학년 ${c.class_num}반] 학생 ${c.student_count}명`,
      latest ? `최근학기 평균 ${c.latest_overall_avg}점 | 강점: ${latest.best_subject} | 약점: ${latest.worst_subject}` : '',
      `결석 ${c.attendance?.absence ?? 0}건 | 상담 ${c.counseling_count}건`,
      riskNames ? `관찰필요: ${riskNames}` : '관찰필요 학생 없음',
    ].filter(Boolean).join('\n');
  }).join('\n\n');
}

// ── 핸들러: COUNSELING_SEARCH (Qdrant 벡터 검색) ────────────
async function handleCounselingSearch(question) {
  const vector = await embed(question);
  const [counselings, feedbacks] = await Promise.all([
    qdrant.search('counseling_vectors', { vector, limit: 4, with_payload: true, score_threshold: 0.5 }).catch(() => []),
    qdrant.search('feedback_vectors',   { vector, limit: 3, with_payload: true, score_threshold: 0.5 }).catch(() => []),
  ]);

  const parts = [];
  if (counselings.length) {
    parts.push('【상담 기록】');
    counselings.forEach(r => {
      const p = r.payload;
      parts.push(`${p.student_name} (${new Date(p.counseling_date).toLocaleDateString('ko-KR')})\n${p.main_content}${p.next_plan ? '\n→ ' + p.next_plan : ''}`);
    });
  }
  if (feedbacks.length) {
    parts.push('【피드백】');
    feedbacks.forEach(r => {
      const p = r.payload;
      parts.push(`${p.student_name} [${p.category}] ${p.content}`);
    });
  }
  return parts.join('\n\n') || '관련 기록을 찾을 수 없습니다.';
}

// ── 핸들러: GENERAL (Qdrant 텍스트 벡터 검색 fallback) ───────
async function handleGeneral(question) {
  const vector = await embed(question);
  const [counselings, feedbacks] = await Promise.all([
    qdrant.search('counseling_vectors', { vector, limit: 3, with_payload: true, score_threshold: 0.5 }).catch(() => []),
    qdrant.search('feedback_vectors',   { vector, limit: 3, with_payload: true, score_threshold: 0.5 }).catch(() => []),
  ]);

  const parts = [];
  if (counselings.length) {
    parts.push('【관련 상담 기록】');
    counselings.forEach(r => parts.push(`▶ ${r.payload.student_name}: ${r.payload.main_content}`));
  }
  if (feedbacks.length) {
    parts.push('【관련 피드백】');
    feedbacks.forEach(r => parts.push(`▶ ${r.payload.student_name} [${r.payload.category}]: ${r.payload.content}`));
  }
  return parts.join('\n') || '관련 데이터를 찾을 수 없습니다.';
}

// ── 메인: 의도 분류 → 라우팅 → 답변 ─────────────────────────
async function chat(question, conversationHistory = []) {
  // 1. 의도 분류
  const intent = await classifyIntent(question);
  console.log('[의도]', JSON.stringify(intent));

  // 2. 의도별 데이터 조회
  let contextData = '';
  try {
    switch (intent.intent) {
      case 'RANKING':           contextData = await handleRanking(intent);               break;
      case 'FILTER':            contextData = await handleFilter(intent);                break;
      case 'STUDENT_DETAIL':    contextData = await handleStudentDetail(intent, question); break;
      case 'TREND':             contextData = await handleTrend(intent);                 break;
      case 'CLASS_OVERVIEW':    contextData = await handleClassOverview();               break;
      case 'COUNSELING_SEARCH': contextData = await handleCounselingSearch(question);   break;
      default:                  contextData = await handleGeneral(question);            break;
    }
  } catch (e) {
    console.error('[핸들러 오류]', e.message);
    contextData = await handleGeneral(question).catch(() => '');
  }

  // 3. Gemini 최종 답변
  const system = `당신은 학교 학생 관리 시스템의 AI 도우미입니다.
교사 질문에 아래 데이터를 바탕으로 정확하고 간결하게 답변하세요.
데이터에 없는 내용은 추측하지 마세요. 한국어로 답변하세요.

데이터:
${contextData || '관련 데이터가 없습니다.'}`;

  const history = conversationHistory.map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const answer = await generate(
    [...history, { role: 'user', parts: [{ text: question }] }],
    system
  );

  return { answer, intent: intent.intent, sources: [] };
}

module.exports = { chat };
