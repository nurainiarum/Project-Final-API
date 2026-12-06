'use strict';

const crypto = require('crypto');

const TOKEN_TTL_SECONDS = 3600;

/**
 * Menghasilkan hash password menggunakan scrypt dan salt acak 16 byte.
 */
exports.hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
};

/**
 * Memverifikasi password terhadap format salt:hash menggunakan timingSafeEqual.
 */
exports.verifyPassword = (password, stored) => {
  try {
    const [salt, hash] = String(stored).split(':');
    if (!salt || !hash) return false;

    const test = crypto.scryptSync(String(password), salt, 64);
    const real = Buffer.from(hash, 'hex');
    return real.length === test.length && crypto.timingSafeEqual(real, test);
  } catch {
    return false;
  }
};

const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');

function sign(data) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET belum diatur');
  }
  return crypto
    .createHmac('sha256', process.env.JWT_SECRET)
    .update(data)
    .digest('base64url');
}

/**
 * Membuat JWT bertanda tangan HS256 dengan masa berlaku (exp).
 */
exports.createToken = (user, ttlSeconds = TOKEN_TTL_SECONDS) => {
  const header = b64({ alg: 'HS256', typ: 'JWT' });
  const payload = b64({
    sub: user.id,
    username: user.username,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  });
  const unsigned = `${header}.${payload}`;
  return `${unsigned}.${sign(unsigned)}`;
};

/**
 * Memverifikasi tanda tangan JWT dan masa berlaku exp. Mengembalikan payload atau null.
 */
exports.verifyToken = (token) => {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    if (!header || !payload || !signature) return null;

    const expected = Buffer.from(sign(`${header}.${payload}`), 'base64url');
    const actual = Buffer.from(signature, 'base64url');
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      return null;
    }

    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      !decoded.sub ||
      !['admin', 'mahasiswa'].includes(decoded.role) ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return decoded;
  } catch {
    return null;
  }
};

/**
 * Membandingkan API key dari request secara aman terhadap process.env.API_KEY.
 */
exports.checkApiKey = (apiKey) => {
  const given = Buffer.from(String(apiKey || ''));
  const real = Buffer.from(String(process.env.API_KEY || ''));
  return (
    real.length > 0 &&
    given.length === real.length &&
    crypto.timingSafeEqual(given, real)
  );
};

exports.TOKEN_TTL_SECONDS = TOKEN_TTL_SECONDS;
