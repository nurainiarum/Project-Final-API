'use strict';

const http = require('http');
const { send } = require('./src/http-utils');
const router = require('./src/router');
require('./src/routes');

const PORT = process.env.PORT || 3000;

const server = http.createServer(async (req, res) => {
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

  try {
    await found.handler(req, res, found.params, {});
  } catch (err) {
    console.error('[Server Error]', err.message);
    send(res, 500, { error: 'Kesalahan server' });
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
