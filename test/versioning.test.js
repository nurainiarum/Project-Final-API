'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const os = require('os');
const fs = require('fs');
const path = require('path');

process.env.API_KEY = process.env.API_KEY || 'test-api-key';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';

const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-ver-'));
const srcDataDir = path.join(__dirname, '..', 'data');
fs.copyFileSync(path.join(srcDataDir, 'tasks.json'), path.join(tmpDataDir, 'tasks.json'));
fs.copyFileSync(path.join(srcDataDir, 'courses.json'), path.join(tmpDataDir, 'courses.json'));
process.env.DATA_DIR = tmpDataDir;

const server = require('../server');
const { createToken } = require('../src/auth');
const { V1_SUNSET_DATE, toV1, toV2Task, wrapV2 } = require('../src/versions');

let baseUrl;
let adminToken;

function get(reqPath, includeToken = false) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, baseUrl);
    const headers = { 'x-api-key': process.env.API_KEY };
    if (includeToken) headers.Authorization = `Bearer ${adminToken}`;

    http
      .get(url, { headers }, (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(raw) }));
      })
      .on('error', reject);
  });
}

test.before(async () => {
  adminToken = createToken({ id: 'user-admin', username: 'admin', role: 'admin' });
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tmpDataDir, { recursive: true, force: true });
});

test('Transformasi toV1, toV2Task, dan wrapV2 bekerja konsisten', () => {
  const sample = {
    id: 'task-1',
    courseId: 1,
    ownerId: 'user-1',
    title: 'Contoh',
    description: 'Desc',
    priority: 'high',
    status: 'pending',
    deadline: '2026-12-31',
    tags: ['api'],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const v1 = toV1(sample);
  assert.equal(v1.deadline, '2026-12-31');
  assert.equal(v1.courseId, undefined);

  const v2 = toV2Task(sample);
  assert.deepEqual(v2.deadline, {
    date: '2026-12-31',
    isHoliday: false,
    holidayName: null,
  });

  const wrapped = wrapV2([v2], { total: 1 });
  assert.equal(wrapped.meta.version, 'v2');
  assert.equal(wrapped.meta.total, 1);
});

test('GET /v1/tasks dan GET /v1/tasks/:id mengembalikan bentuk lama + header Sunset', async () => {
  const listRes = await get('/v1/tasks', false);
  assert.equal(listRes.status, 200);
  assert.equal(listRes.headers.sunset, V1_SUNSET_DATE);
  assert.equal(listRes.headers.deprecation, 'true');
  assert.ok(listRes.headers.link.includes('/v2/tasks'));
  assert.equal(listRes.body.success, true);
  assert.equal(typeof listRes.body.data[0].deadline, 'string');
  assert.equal(listRes.body.data[0].courseId, undefined);

  const detailRes = await get('/v1/tasks/task-utama-kelompok1', false);
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.headers.sunset, V1_SUNSET_DATE);
  assert.equal(typeof detailRes.body.data.deadline, 'string');
});

test('GET /v2/tasks mengembalikan bentuk baru { data, meta } + deadline objek secara paralel dengan /v1', async () => {
  const [v1Res, v2Res] = await Promise.all([
    get('/v1/tasks', false),
    get('/v2/tasks', true),
  ]);

  assert.equal(v1Res.status, 200);
  assert.equal(v2Res.status, 200);
  assert.equal(v2Res.body.meta.version, 'v2');
  assert.equal(typeof v2Res.body.data[0].deadline, 'object');
  assert.equal(typeof v2Res.body.data[0].deadline.date, 'string');
  assert.equal(v2Res.headers.sunset, undefined);
});
