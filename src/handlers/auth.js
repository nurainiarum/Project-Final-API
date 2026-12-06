'use strict';

const store = require('../store');
const { send, readBody } = require('../http-utils');
const { verifyPassword, createToken, TOKEN_TTL_SECONDS } = require('../auth');

/**
 * POST /v2/auth/login — memverifikasi kredensial user dan mengembalikan JWT token.
 * Pesan gagal dibuat identik untuk username salah maupun password salah.
 */
exports.login = async (req, res) => {
  let body;
  try {
    body = await readBody(req);
  } catch {
    return send(res, 400, { error: 'JSON tidak valid' });
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!username || !password) {
    return send(res, 400, { error: 'username dan password wajib diisi' });
  }

  const users = store.read('users');
  const user = users.find((u) => u.username === username);

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return send(res, 401, { error: 'Username atau password salah' });
  }

  const token = createToken(user);
  return send(res, 200, {
    token,
    expiresIn: TOKEN_TTL_SECONDS,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
    },
  });
};
