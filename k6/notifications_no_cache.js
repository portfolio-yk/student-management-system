/**
 * k6 - 알림 폴링 테스트 (Redis 캐시 없이 매번 DB 조회)
 * 실행: k6 run k6/notifications_no_cache.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '20s', target: 30  },
    { duration: '1m',  target: 100 },
    { duration: '20s', target: 0   },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
  },
};

const BASE_URL = 'http://localhost:3000';

export function setup() {
  const res = http.post(
    `${BASE_URL}/api/login`,
    JSON.stringify({ login_id: 'teacher_kim', password: 'password123' }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  return { token: JSON.parse(res.body).accessToken };
}

export default function ({ token }) {
  const res = http.get(`${BASE_URL}/api/notifications`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  check(res, { 'status 200': r => r.status === 200 });
  sleep(3);
}
