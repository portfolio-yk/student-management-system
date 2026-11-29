/**
 * k6 부하 테스트 — 4개 조회 API 혼합 시나리오
 *
 *   학생 목록 : 학생 상세 : 성적 조회 : 강의 목록 = 3 : 3 : 3 : 1
 *   요청 사이 대기 0.5 ~ 1.5초
 *   30초 동안 300 VU 까지 증가(워밍업) → 300 VU 로 3분 유지
 *   API별 tag(api=...)로 p95 응답시간을 따로 집계
 *
 * 준비:
 *   docker compose up -d postgres          # DB 컨테이너 (CPU 2코어 제한)
 *   python perf/seed_perf.py [--no-index]  # 데이터 적재 + k6/data/student_ids.json 생성
 *   (cd backend && node server.js)         # API 서버 (커넥션 풀 기본값 10)
 *
 * 실행:
 *   k6 run -e RESULT=before k6/mixed_load.js
 *   k6 run -e RESULT=after  k6/mixed_load.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const SEMESTERS = [[2022, 1], [2022, 2], [2023, 1], [2023, 2], [2024, 1], [2024, 2], [2025, 1], [2025, 2]];

const studentIds = new SharedArray('studentIds', () => JSON.parse(open('./data/student_ids.json')));

export const options = {
  scenarios: {
    mixed: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 300 },  // 워밍업
        { duration: '3m',  target: 300 },  // 유지
      ],
      gracefulRampDown: '10s',
    },
  },
  // 태그별 threshold 를 걸어두면 summary 에 API별 p95 가 따로 출력된다
  thresholds: {
    'http_req_duration{api:students_list}':  ['p(95)<3000'],
    'http_req_duration{api:student_detail}': ['p(95)<3000'],
    'http_req_duration{api:grades}':         ['p(95)<3000'],
    'http_req_duration{api:courses}':        ['p(95)<3000'],
    http_req_failed: ['rate<0.01'],
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export function setup() {
  const res = http.post(
    `${BASE_URL}/api/login`,
    JSON.stringify({ login_id: 'teacher_kim', password: 'password123' }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  if (res.status !== 200) throw new Error(`로그인 실패 (HTTP ${res.status}): ${res.body}`);
  return { token: res.json('accessToken') };
}

const pick = arr => arr[Math.floor(Math.random() * arr.length)];

export default function ({ token }) {
  // name 태그로 URL을 묶어 시계열 수가 학생 ID만큼 늘어나지 않게 한다
  const params = (api) => ({ headers: { Authorization: `Bearer ${token}` }, tags: { api, name: api } });
  const id = pick(studentIds);
  const r = Math.random() * 10;  // 3 : 3 : 3 : 1

  let res;
  if (r < 3) {
    const offset = Math.floor(Math.random() * (studentIds.length - 20));
    res = http.get(`${BASE_URL}/api/students?limit=20&offset=${offset}`, params('students_list'));
  } else if (r < 6) {
    res = http.get(`${BASE_URL}/api/students/${id}`, params('student_detail'));
  } else if (r < 9) {
    const [year, semester] = pick(SEMESTERS);
    res = http.get(`${BASE_URL}/api/students/${id}/grades?year=${year}&semester=${semester}`, params('grades'));
  } else {
    res = http.get(`${BASE_URL}/api/courses`, params('courses'));
  }
  check(res, { 'status 200': x => x.status === 200 });

  sleep(0.5 + Math.random());  // 0.5 ~ 1.5초
}

export function handleSummary(data) {
  const apis = ['students_list', 'student_detail', 'grades', 'courses'];
  const ms = v => (v === undefined ? '-' : `${v.toFixed(1)}ms`);
  const lines = apis.map(api => {
    const m = data.metrics[`http_req_duration{api:${api}}`]?.values || {};
    return `${api.padEnd(16)} avg ${ms(m.avg).padStart(10)}  p95 ${ms(m['p(95)']).padStart(10)}  p99 ${ms(m['p(99)']).padStart(10)}`;
  });
  const reqs = data.metrics.http_reqs.values;
  const failed = data.metrics.http_req_failed.values.rate;
  const text = [
    `── ${__ENV.RESULT || 'run'} ──`,
    ...lines,
    `total reqs ${reqs.count} (${reqs.rate.toFixed(1)}/s), failed ${(failed * 100).toFixed(2)}%`,
    '',
  ].join('\n');

  const out = { stdout: text };
  if (__ENV.RESULT) {
    out[`k6/results/${__ENV.RESULT}.json`] = JSON.stringify(data, null, 2);
    out[`k6/results/${__ENV.RESULT}.txt`] = text;
  }
  return out;
}
