'use strict';

const http = require('http');
const { send } = require('./src/http-utils');
const router = require('./src/router');
const middleware = require('./src/middleware');
const { rolesFor } = require('./src/access');
require('./src/routes');

const PORT = process.env.PORT || 3000;

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, x-api-key, Authorization',
    });
    return res.end();
  }

  try {
    // 1. Pemeriksaan API key untuk seluruh request
    middleware.requireApiKey(req);

    // 2. Pencocokan route (404 / 405)
    const { pathname } = new URL(req.url, 'http://localhost');
    const found = router.match(req.method, pathname);

    if (!found) {
      return send(res, 404, { error: 'Endpoint tidak ditemukan' });
    }

    if (found.notAllowed) {
      return send(
        res,
        405,
        { error: 'Metode tidak diizinkan' },
        { Allow: found.allow.join(', ') }
      );
    }

    // 3. Pemeriksaan token & role sesuai matriks akses
    const allowedRoles = rolesFor(req.method, pathname);
    let ctx = {};
    if (allowedRoles !== null) {
      ctx = middleware.authenticate(req);
      middleware.requireRole(ctx, allowedRoles);
    }

    await found.handler(req, res, found.params, ctx);
  } catch (err) {
    const status = err.status || 500;
    if (status === 500) {
      console.error('[Server Error]', err.message);
    }
    send(res, status, { error: status === 500 ? 'Kesalahan server' : err.message });
  }
});

module.exports = server;

if (require.main === module) {
  console.log(
    "To-do Manager API — Nur'aini Asmaningrum (F5512520081)\n" +
      'Program Studi S1 Teknik Informatika — Universitas Tadulako'
  );
  server.listen(PORT, () => {
    console.log(`\n  Server aktif -> http://localhost:${PORT}`);
    console.log('  Tekan Ctrl+C untuk menghentikan server.\n');
  });
}
