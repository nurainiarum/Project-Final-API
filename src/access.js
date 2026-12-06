'use strict';

/**
 * Menentukan daftar role yang diizinkan berdasarkan metode HTTP dan path.
 * Mengembalikan null jika cukup API key tanpa Bearer token.
 */
exports.rolesFor = (method, pathname) => {
  const clean = pathname.replace(/\/$/, '') || '/';
  const m = method.toUpperCase();

  // Endpoint publik (tetap butuh x-api-key)
  if (m === 'POST' && clean === '/v2/auth/login') return null;
  if (m === 'GET' && clean.startsWith('/v1/')) return null;

  // Endpoint /v2/courses
  if (clean === '/v2/courses' || clean.startsWith('/v2/courses/')) {
    if (m === 'GET') return ['admin', 'mahasiswa'];
    return ['admin'];
  }

  // Endpoint /v2/tasks
  if (clean === '/v2/tasks' || clean.startsWith('/v2/tasks/')) {
    if (m === 'DELETE') return ['admin'];
    return ['admin', 'mahasiswa'];
  }

  // Endpoint GraphQL
  if (m === 'POST' && clean === '/graphql') {
    return ['admin', 'mahasiswa'];
  }

  return ['admin', 'mahasiswa'];
};
