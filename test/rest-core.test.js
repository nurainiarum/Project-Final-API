'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const os = require('os');
const fs = require('fs');
const path = require('path');

process.env.API_KEY = process.env.API_KEY || 'test-api-key';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';

const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-rest-'));
const srcDataDir = path.join(__dirname, '..', 'data');
fs.copyFileSync(path.join(srcDataDir, 'tasks.json'), path.join(tmpDataDir, 'tasks.json'));
fs.copyFileSync(path.join(srcDataDir, 'courses.json'), path.join(tmpDataDir, 'courses.json'));
process.env.DATA_DIR = tmpDataDir;

const server = require('../server');
const { createToken } = require('../src/auth');

let baseUrl;
let adminToken;

function request(method, reqPath, body = null, rawBody = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, baseUrl);
    const payload = rawBody !== null ? rawBody : body !== null ? JSON.stringify(body) : null;
    const headers = {
      'x-api-key': process.env.API_KEY,
      Authorization: `Bearer ${adminToken}`,
    };
    if (payload !== null) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request(url, { method, headers }, (res) => {
      let raw = '';
      res.on('data', (chunk) => (raw += chunk));
      res.on('end', () => {
        let parsed = raw;
        try {
          parsed = JSON.parse(raw);
        } catch {
          // biarkan string
        }
        resolve({ status: res.statusCode, headers: res.headers, body: parsed });
      });
    });

    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

test.before(async () => {
  adminToken = createToken({ id: 'user-admin', username: 'admin', role: 'admin' });

  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tmpDataDir, { recursive: true, force: true });
});

test('CRUD /v2/courses, duplikat 409, dan proteksi hapus 409', async () => {
  const listRes = await request('GET', '/v2/courses');
  assert.equal(listRes.status, 200);
  assert.ok(listRes.body.data.length >= 6);

  const createRes = await request('POST', '/v2/courses', {
    kode: 'IF9901',
    nama: 'Keamanan Jaringan',
    dosen: 'Tim Dosen Keamanan',
    semester: 5,
  });
  assert.equal(createRes.status, 201);
  const id = createRes.body.data.id;
  assert.equal(createRes.headers.location, `/v2/courses/${id}`);

  const dupRes = await request('POST', '/v2/courses', {
    kode: 'IF9901',
    nama: 'Duplikat',
    dosen: 'Dosen',
    semester: 5,
  });
  assert.equal(dupRes.status, 409);

  const conflictDel = await request('DELETE', '/v2/courses/1');
  assert.equal(conflictDel.status, 409);

  const delRes = await request('DELETE', `/v2/courses/${id}`);
  assert.equal(delRes.status, 200);
});

test('CRUD /v2/tasks, relasi courseId, filter, 404, 405, dan 400 JSON rusak', async () => {
  const badCourse = await request('POST', '/v2/tasks', {
    title: 'Tugas invalid course',
    courseId: 9999,
  });
  assert.equal(badCourse.status, 400);

  const createRes = await request('POST', '/v2/tasks', {
    title: 'Tugas REST baru',
    courseId: 2,
    priority: 'high',
    deadline: '2026-12-28',
  });
  assert.equal(createRes.status, 201);
  const taskId = createRes.body.data.id;

  const filterRes = await request('GET', '/v2/tasks?courseId=2');
  assert.equal(filterRes.status, 200);
  assert.ok(filterRes.body.data.some((t) => t.id === taskId));

  const putRes = await request('PUT', `/v2/tasks/${taskId}`, { status: 'done' });
  assert.equal(putRes.status, 200);
  assert.equal(putRes.body.data.status, 'done');

  const delRes = await request('DELETE', `/v2/tasks/${taskId}`);
  assert.equal(delRes.status, 200);

  const notFound = await request('GET', '/v2/tidak-ada');
  assert.equal(notFound.status, 404);

  const methodNotAllowed = await request('PATCH', '/v2/tasks');
  assert.equal(methodNotAllowed.status, 405);
  assert.ok(methodNotAllowed.headers.allow.includes('GET'));

  const badJson = await request('POST', '/v2/courses', null, '{rusak');
  assert.equal(badJson.status, 400);
  assert.equal(badJson.body.error, 'JSON tidak valid');
});
