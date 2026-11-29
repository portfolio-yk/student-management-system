/**
 * k6 부하 테스트 - 로그인 (bcrypt CPU 병목)
 *
 * 측정 목적: PM2 cluster 도입 전후 처리량 비교
 * 실행: k6 run k6/login.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const errorRate = new Rate('error_rate');
const loginDuration = new Trend('login_duration');

export const options = {
  stages: [
    { duration: '30s', target: 10 },  // 10명까지 ramp-up
    { duration: '1m',  target: 30 },  // 30명 유지
    { duration: '30s', target: 50 },  // 50명까지 증가
    { duration: '30s', target: 0  },  // ramp-down
  ],
  thresholds: {
    http_req_duration: ['p(95)<3000'],
    error_rate:        ['rate<0.1'],
  },
};

const BASE_URL = 'http://localhost:3000';

export default function () {
  const res = http.post(
    `${BASE_URL}/api/login`,
    JSON.stringify({ login_id: 'teacher_kim', password: 'password123' }),
    { headers: { 'Content-Type': 'application/json' } }
  );

  const ok = check(res, {
    'status 200':        r => r.status === 200,
    'has accessToken':   r => JSON.parse(r.body)?.accessToken !== undefined,
    'response < 2000ms': r => r.timings.duration < 2000,
  });

  loginDuration.add(res.timings.duration);
  errorRate.add(!ok);
  sleep(1);
}
