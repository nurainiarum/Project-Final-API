'use strict';

const http = require('http');

const HOST = 'localhost';
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY || '';

function buildHeaders(token = null, extra = {}) {
  const headers = {
    'x-api-key': API_KEY,
    ...extra,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function request(method, reqPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const payload = body !== null ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (payload !== null) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request({ hostname: HOST, port: PORT, path: reqPath, method, headers: reqHeaders }, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(raw) });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, body: raw });
        }
      });
    });

    req.on('error', (err) => {
      reject(new Error(`Gagal terhubung ke ${HOST}:${PORT}. Pastikan server menyala (${err.message})`));
    });
    if (payload !== null) req.write(payload);
    req.end();
  });
}

function printStep(label, res) {
  const icon = res.status >= 400 ? '✗' : '✓';
  console.log(`\n${'─'.repeat(64)}`);
  console.log(`${icon} ${label} -> HTTP ${res.status}`);
  if (res.status === 401) {
    console.log(`  Pesan: Tidak terautentikasi (401) — ${res.body.error}`);
  } else if (res.status === 403) {
    console.log(`  Pesan: Akses ditolak (403) — ${res.body.error}`);
  }
  if (res.headers.sunset) {
    console.log(`  Header Sunset: ${res.headers.sunset} | Deprecation: ${res.headers.deprecation}`);
  }
  console.log(JSON.stringify(res.body, null, 2));
}

async function main() {
  if (!API_KEY) {
    console.error('ERROR: API_KEY belum diatur. Jalankan dengan: node --env-file=.env console/client.js');
    process.exit(1);
  }

  console.log('═══ CLIENT CONSOLE — Project Final API (Untad) ═══');

  // 1. Skenario gagal tanpa API key (401)
  const noKey = await request('GET', '/v2/tasks', null, {});
  printStep('[401] GET /v2/tasks tanpa x-api-key', noKey);

  // 2. Skenario gagal tanpa token (401)
  const noToken = await request('GET', '/v2/tasks', null, buildHeaders());
  printStep('[401] GET /v2/tasks tanpa Bearer token', noToken);

  // 3. Login admin dan mahasiswa
  const loginAdmin = await request(
    'POST',
    '/v2/auth/login',
    {
      username: process.env.ADMIN_USER || 'admin',
      password: process.env.ADMIN_PASS || 'admin123',
    },
    buildHeaders()
  );
  printStep('POST /v2/auth/login (admin)', loginAdmin);
  const adminToken = loginAdmin.body.token;

  const loginMhs = await request(
    'POST',
    '/v2/auth/login',
    {
      username: process.env.MHS_USER || 'mahasiswa1',
      password: process.env.MHS_PASS || 'mhs123',
    },
    buildHeaders()
  );
  printStep('POST /v2/auth/login (mahasiswa1)', loginMhs);
  const mhsToken = loginMhs.body.token;

  // 4. Mahasiswa membaca courses dan membuat task baru
  const courses = await request('GET', '/v2/courses', null, buildHeaders(mhsToken));
  printStep('GET /v2/courses', courses);

  const created = await request(
    'POST',
    '/v2/tasks',
    {
      courseId: 1,
      title: 'Demo Client Console Final Project',
      priority: 'high',
      deadline: { date: '2026-12-25' },
    },
    buildHeaders(mhsToken)
  );
  printStep('POST /v2/tasks (mahasiswa1)', created);
  const createdId = created.body?.data?.id;

  if (createdId) {
    // 5. Cek deadline-info (Nager.Date + Open-Meteo)
    const info = await request('GET', `/v2/tasks/${createdId}/deadline-info`, null, buildHeaders(mhsToken));
    printStep(`GET /v2/tasks/${createdId}/deadline-info`, info);

    // 6. Skenario 403: mahasiswa mencoba DELETE task
    const mhsDel = await request('DELETE', `/v2/tasks/${createdId}`, null, buildHeaders(mhsToken));
    printStep(`[403] DELETE /v2/tasks/${createdId} oleh mahasiswa1`, mhsDel);

    // 7. Pembersihan: admin menghapus task demo
    const adminDel = await request('DELETE', `/v2/tasks/${createdId}`, null, buildHeaders(adminToken));
    printStep(`DELETE /v2/tasks/${createdId} oleh admin`, adminDel);
  }

  // 8. Query GraphQL
  const gql = await request(
    'POST',
    '/graphql',
    { query: '{ courses { id kode nama } }' },
    buildHeaders(adminToken)
  );
  printStep('POST /graphql', gql);

  // 9. Cek /v1 dengan header Sunset
  const v1 = await request('GET', '/v1/tasks', null, buildHeaders());
  printStep('GET /v1/tasks (deprecated + Sunset)', v1);

  console.log('\n✅ Selesai menjalankan seluruh skenario Client Console.');
}

main().catch((err) => {
  console.error('ERROR:', err.message);
  process.exit(1);
});
