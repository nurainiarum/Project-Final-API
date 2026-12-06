'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const os = require('os');
const fs = require('fs');
const path = require('path');

process.env.API_KEY = process.env.API_KEY || 'test-api-key';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';

const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-ext-'));
const srcDataDir = path.join(__dirname, '..', 'data');
fs.copyFileSync(path.join(srcDataDir, 'tasks.json'), path.join(tmpDataDir, 'tasks.json'));
fs.copyFileSync(path.join(srcDataDir, 'courses.json'), path.join(tmpDataDir, 'courses.json'));
process.env.DATA_DIR = tmpDataDir;

const server = require('../server');
const { createToken } = require('../src/auth');
const external = require('../src/external');

let baseUrl;
let adminToken;

function get(reqPath) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, baseUrl);
    http
      .get(
        url,
        {
          headers: {
            'x-api-key': process.env.API_KEY,
            Authorization: `Bearer ${adminToken}`,
          },
        },
        (res) => {
          let raw = '';
          res.on('data', (c) => (raw += c));
          res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(raw) }));
        }
      )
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
  external.setFetcher(null);
  external.clearCache();
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tmpDataDir, { recursive: true, force: true });
});

test('getHoliday dan getWeather berhasil dengan data mock dan cache Nager.Date', async () => {
  external.clearCache();
  const todayStr = new Date().toISOString().slice(0, 10);
  let holidayCalls = 0;

  external.setFetcher(async (url) => {
    if (url.includes('date.nager.at')) {
      holidayCalls += 1;
      return {
        ok: true,
        json: async () => [{ date: todayStr, localName: 'Hari Uji Nasional', name: 'Test Day' }],
      };
    }
    return {
      ok: true,
      json: async () => ({
        daily: {
          time: [todayStr],
          weather_code: [3],
          temperature_2m_max: [32.5],
          temperature_2m_min: [24.1],
          precipitation_probability_max: [40],
        },
      }),
    };
  });

  const h1 = await external.getHoliday(todayStr);
  const h2 = await external.getHoliday(todayStr);
  assert.equal(h1.available, true);
  assert.equal(h1.isHoliday, true);
  assert.equal(h1.holidayName, 'Hari Uji Nasional');
  assert.equal(h2.isHoliday, true);
  assert.equal(holidayCalls, 1, 'Pemanggilan kedua pada tahun sama harus memakai cache');

  const w = await external.getWeather(todayStr);
  assert.equal(w.available, true);
  assert.equal(w.location, 'Palu, Sulawesi Tengah');
  assert.equal(w.temperatureMax, 32.5);
});

test('Server tetap menjawab 200 dengan fallback available: false saat Public API mati', async () => {
  external.clearCache();
  external.setFetcher(async () => {
    throw new Error('Network offline');
  });

  const res = await get('/v2/tasks/task-utama-kelompok1/deadline-info');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.holiday.available, false);
  assert.equal(res.body.data.weather.available, false);
  assert.ok(Array.isArray(res.body.data.sources));
});
