'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const os = require('os');
const fs = require('fs');
const path = require('path');

process.env.API_KEY = process.env.API_KEY || 'test-api-key';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';

const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-sec-'));
const srcDataDir = path.join(__dirname, '..', 'data');
fs.copyFileSync(path.join(srcDataDir, 'tasks.json'), path.join(tmpDataDir, 'tasks.json'));
fs.copyFileSync(path.join(srcDataDir, 'courses.json'), path.join(tmpDataDir, 'courses.json'));
process.env.DATA_DIR = tmpDataDir;

const server = require('../server');
const { hashPassword, createToken, verifyToken } = require('../src/auth');

const usersFile = path.join(tmpDataDir, 'users.json');

let baseUrl;

function sendReq(method, reqPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, baseUrl);
    const payload = body !== null ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (payload !== null) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request(url, { method, headers: reqHeaders }, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(raw) });
      });
    });

    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

test.before(async () => {
  fs.writeFileSync(
    usersFile,
    JSON.stringify(
      [
        { id: 'user-admin', username: 'admin', passwordHash: hashPassword('admin123'), role: 'admin' },
        { id: 'user-mahasiswa1', username: 'mahasiswa1', passwordHash: hashPassword('mhs123'), role: 'mahasiswa' },
        { id: 'user-mahasiswa2', username: 'mahasiswa2', passwordHash: hashPassword('mhs123'), role: 'mahasiswa' },
      ],
      null,
      2
    ),
    'utf8'
  );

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

test('Tanpa atau salah x-api-key ditolak dengan 401', async () => {
  const noKey = await sendReq('GET', '/v2/tasks');
  assert.equal(noKey.status, 401);

  const wrongKey = await sendReq('GET', '/v2/tasks', null, { 'x-api-key': 'salah' });
  assert.equal(wrongKey.status, 401);
});

test('Login valid menghasilkan JWT bertanda tangan, login salah menghasilkan 401 identik', async () => {
  const wrongUser = await sendReq(
    'POST',
    '/v2/auth/login',
    { username: 'tidakada', password: 'abc' },
    { 'x-api-key': process.env.API_KEY }
  );
  const wrongPass = await sendReq(
    'POST',
    '/v2/auth/login',
    { username: 'admin', password: 'salah' },
    { 'x-api-key': process.env.API_KEY }
  );
  assert.equal(wrongUser.status, 401);
  assert.equal(wrongPass.status, 401);
  assert.equal(wrongUser.body.error, wrongPass.body.error);

  const ok = await sendReq(
    'POST',
    '/v2/auth/login',
    { username: 'admin', password: 'admin123' },
    { 'x-api-key': process.env.API_KEY }
  );
  assert.equal(ok.status, 200);
  assert.equal(typeof ok.body.token, 'string');
  const decoded = verifyToken(ok.body.token);
  assert.equal(decoded.role, 'admin');
  assert.ok(decoded.exp > Math.floor(Date.now() / 1000));
});

test('Tanpa token, token dimodifikasi, atau token kedaluwarsa ditolak 401', async () => {
  const noToken = await sendReq('GET', '/v2/courses', null, { 'x-api-key': process.env.API_KEY });
  assert.equal(noToken.status, 401);

  const badToken = await sendReq('GET', '/v2/courses', null, {
    'x-api-key': process.env.API_KEY,
    Authorization: 'Bearer aaa.bbb.ccc',
  });
  assert.equal(badToken.status, 401);

  const expiredToken = createToken({ id: 'user-admin', username: 'admin', role: 'admin' }, -10);
  const expRes = await sendReq('GET', '/v2/courses', null, {
    'x-api-key': process.env.API_KEY,
    Authorization: `Bearer ${expiredToken}`,
  });
  assert.equal(expRes.status, 401);
});

test('Kontrol role dan kepemilikan mengembalikan 403 untuk mahasiswa', async () => {
  const loginMhs = await sendReq(
    'POST',
    '/v2/auth/login',
    { username: 'mahasiswa1', password: 'mhs123' },
    { 'x-api-key': process.env.API_KEY }
  );
  const mhsHeaders = {
    'x-api-key': process.env.API_KEY,
    Authorization: `Bearer ${loginMhs.body.token}`,
  };

  // Mahasiswa tidak boleh tambah course (403)
  const postCourse = await sendReq(
    'POST',
    '/v2/courses',
    { kode: 'IF001', nama: 'Test', dosen: 'Dosen', semester: 1 },
    mhsHeaders
  );
  assert.equal(postCourse.status, 403);

  // Mahasiswa tidak boleh DELETE task (403)
  const delTask = await sendReq('DELETE', '/v2/tasks/task-utama-kelompok1', null, mhsHeaders);
  assert.equal(delTask.status, 403);

  // Mahasiswa1 tidak boleh ubah task milik mahasiswa2 (403)
  const putOther = await sendReq(
    'PUT',
    '/v2/tasks/task-1793274936099-73',
    { title: 'Diubah orang lain' },
    mhsHeaders
  );
  assert.equal(putOther.status, 403);

  // Mahasiswa1 boleh ubah task miliknya sendiri (200)
  const putOwn = await sendReq(
    'PUT',
    '/v2/tasks/task-utama-kelompok1',
    { status: 'in-progress' },
    mhsHeaders
  );
  assert.equal(putOwn.status, 200);
});
