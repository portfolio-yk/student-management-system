/**
 * k6 부하 테스트 - 알림 폴링 (Redis 캐시 병목)
 *
 * 측정 목적: Redis 캐시 도입 전후 응답시간 비교
 * 실행: k6 run k6/notifications.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const errorRate = new Rate('error_rate');

export const options = {
  stages: [
    { duration: '30s', target: 20  },
    { duration: '1m',  target: 100 },  // polling 특성상 많은 동시 요청
    { duration: '30s', target: 0   },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    error_rate:        ['rate<0.05'],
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
    headers: {
      'Content-Type':  'application/json',
      'Authorization': `Bearer ${token}`,
    },
  });

  check(res, { 'status 200': r => r.status === 200 });
  errorRate.add(res.status !== 200);
  sleep(3); // 3초마다 polling 시뮬레이션
}
