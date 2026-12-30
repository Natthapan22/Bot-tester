// โหลดเบา: 2 ผู้ใช้จำลอง 30 วินาที เรียกผ่าน npx bot-tester k6 --site <เว็บ> ซึ่งเช็ก owned และ allowlist ให้ก่อน
import http from 'k6/http';
import { check, sleep } from 'k6';

const urls = JSON.parse(__ENV.TARGETS);

export const options = {
  vus: 2,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: [`p(95)<${__ENV.P95_MS}`],
  },
};

export default function () {
  for (const url of urls) {
    check(http.get(url), { 'status 200': r => r.status === 200 });
    sleep(1);
  }
}
