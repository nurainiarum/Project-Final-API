'use strict';

const auth = require('./auth');

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

exports.httpError = httpError;

/**
 * Memeriksa header x-api-key pada seluruh request masuk (kecuali preflight OPTIONS).
 */
exports.requireApiKey = (req) => {
  if (!auth.checkApiKey(req.headers['x-api-key'])) {
    throw httpError(401, 'API key tidak valid atau tidak disertakan');
  }
};

/**
 * Memverifikasi Authorization: Bearer <token> dan mengembalikan konteks pengguna.
 */
exports.authenticate = (req) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const payload = auth.verifyToken(token);

  if (!payload) {
    throw httpError(401, 'Token tidak valid atau kedaluwarsa');
  }

  return {
    userId: payload.sub,
    username: payload.username,
    role: payload.role,
  };
};

/**
 * Memeriksa apakah role pengguna termasuk dalam daftar role yang diizinkan.
 */
exports.requireRole = (ctx, roles) => {
  if (!ctx || !roles.includes(ctx.role)) {
    throw httpError(403, 'Akses ditolak untuk role ini');
  }
};

/**
 * Helper konteks autentikasi yang dapat dipakai langsung oleh GraphQL maupun handler lain.
 */
exports.getContext = (req) => {
  exports.requireApiKey(req);
  return exports.authenticate(req);
};
