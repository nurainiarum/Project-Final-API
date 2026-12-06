'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const os = require('os');
const fs = require('fs');
const path = require('path');

process.env.API_KEY = process.env.API_KEY || 'test-api-key';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';

const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-gql-'));
const srcDataDir = path.join(__dirname, '..', 'data');
fs.copyFileSync(path.join(srcDataDir, 'tasks.json'), path.join(tmpDataDir, 'tasks.json'));
fs.copyFileSync(path.join(srcDataDir, 'courses.json'), path.join(tmpDataDir, 'courses.json'));
process.env.DATA_DIR = tmpDataDir;

const server = require('../server');
const { createToken } = require('../src/auth');

let baseUrl;
let adminToken;
let mhsToken;

function gqlRequest(body, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL('/graphql', baseUrl);
    const payload = JSON.stringify(body);
    const req = http.request(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          ...headers,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(raw) }));
      }
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

test.before(async () => {
  adminToken = createToken({ id: 'user-admin', username: 'admin', role: 'admin' });
  mhsToken = createToken({ id: 'user-mahasiswa1', username: 'mahasiswa1', role: 'mahasiswa' });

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

test('POST /graphql tanpa API key atau tanpa token ditolak 401', async () => {
  const noKey = await gqlRequest({ query: '{ courses { id nama } }' });
  assert.equal(noKey.status, 401);

  const noToken = await gqlRequest(
    { query: '{ courses { id nama } }' },
    { 'x-api-key': process.env.API_KEY }
  );
  assert.equal(noToken.status, 401);
});

test('Query courses, tasks(status), task(id), dan related data course/tasks bekerja', async () => {
  const authHeaders = {
    'x-api-key': process.env.API_KEY,
    Authorization: `Bearer ${adminToken}`,
  };

  const coursesRes = await gqlRequest(
    { query: '{ courses { id kode nama tasks { id title } } }' },
    authHeaders
  );
  assert.equal(coursesRes.status, 200);
  assert.ok(coursesRes.body.data.courses.length >= 6);
  assert.ok(Array.isArray(coursesRes.body.data.courses[0].tasks));

  const tasksRes = await gqlRequest(
    { query: '{ tasks(status: "in-progress") { id title status course { kode nama } } }' },
    authHeaders
  );
  assert.equal(tasksRes.status, 200);
  assert.ok(tasksRes.body.data.tasks.every((t) => t.status === 'in-progress'));
  assert.ok(tasksRes.body.data.tasks[0].course.nama);

  const singleRes = await gqlRequest(
    { query: '{ task(id: "task-utama-kelompok1") { id title course { nama } } }' },
    authHeaders
  );
  assert.equal(singleRes.status, 200);
  assert.equal(singleRes.body.data.task.id, 'task-utama-kelompok1');
  assert.equal(singleRes.body.data.task.course.nama, 'Rekayasa API');
});

test('Mutation createTask memakai validasi bersama dan menetapkan ownerId dari token', async () => {
  const mhsHeaders = {
    'x-api-key': process.env.API_KEY,
    Authorization: `Bearer ${mhsToken}`,
  };

  const okRes = await gqlRequest(
    {
      query: `mutation {
        createTask(courseId: "1", title: "Tugas GraphQL", deadline: "2026-12-29") {
          id ownerId title course { nama }
        }
      }`,
    },
    mhsHeaders
  );
  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.data.createTask.ownerId, 'user-mahasiswa1');
  assert.equal(okRes.body.data.createTask.course.nama, 'Rekayasa API');

  const badCourseRes = await gqlRequest(
    {
      query: `mutation {
        createTask(courseId: "9999", title: "Invalid Course") { id }
      }`,
    },
    mhsHeaders
  );
  assert.equal(badCourseRes.status, 200);
  assert.ok(badCourseRes.body.errors.some((e) => e.message.includes('courseId')));
});
