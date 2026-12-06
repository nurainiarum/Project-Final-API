'use strict';

const store = require('../store');
const { send, readBody } = require('../http-utils');
const { validateCourse } = require('../validate');
const { wrapV2 } = require('../versions');

exports.list = async (req, res) => {
  const urlObj = new URL(req.url, 'http://localhost');
  const semesterParam = urlObj.searchParams.get('semester');
  let courses = store.read('courses');

  if (semesterParam !== null && semesterParam !== '') {
    courses = courses.filter((c) => String(c.semester) === String(semesterParam));
  }

  return send(
    res,
    200,
    wrapV2(courses, {
      total: courses.length,
      filters: { semester: semesterParam || null },
    })
  );
};

exports.getById = async (req, res, params) => {
  const course = store.read('courses').find((c) => String(c.id) === String(params.id));
  if (!course) {
    return send(res, 404, { error: `Mata kuliah dengan id '${params.id}' tidak ditemukan` });
  }
  return send(res, 200, wrapV2(course));
};

exports.create = async (req, res) => {
  let body;
  try {
    body = await readBody(req);
  } catch {
    return send(res, 400, { error: 'JSON tidak valid' });
  }

  const errors = validateCourse(body, false);
  if (errors.length) {
    return send(res, 400, { error: errors.join('; ') });
  }

  const courses = store.read('courses');
  const normalizedCode = body.kode.trim();
  if (courses.some((c) => c.kode.toLowerCase() === normalizedCode.toLowerCase())) {
    return send(res, 409, { error: `Mata kuliah dengan kode '${normalizedCode}' sudah terdaftar` });
  }

  const nextId = courses.length
    ? Math.max(...courses.map((c) => Number(c.id) || 0)) + 1
    : 1;

  const newCourse = {
    id: nextId,
    kode: normalizedCode,
    nama: body.nama.trim(),
    dosen: body.dosen.trim(),
    semester: Number(body.semester),
  };

  courses.push(newCourse);
  store.write('courses', courses);

  return send(
    res,
    201,
    wrapV2(newCourse, { message: 'Mata kuliah berhasil dibuat' }),
    { Location: `/v2/courses/${newCourse.id}` }
  );
};

exports.update = async (req, res, params) => {
  let body;
  try {
    body = await readBody(req);
  } catch {
    return send(res, 400, { error: 'JSON tidak valid' });
  }

  const courses = store.read('courses');
  const index = courses.findIndex((c) => String(c.id) === String(params.id));
  if (index === -1) {
    return send(res, 404, { error: `Mata kuliah dengan id '${params.id}' tidak ditemukan` });
  }

  const errors = validateCourse(body, true);
  if (errors.length) {
    return send(res, 400, { error: errors.join('; ') });
  }

  if (body.kode !== undefined) {
    const normalizedCode = body.kode.trim();
    const conflict = courses.some(
      (c, i) => i !== index && c.kode.toLowerCase() === normalizedCode.toLowerCase()
    );
    if (conflict) {
      return send(res, 409, { error: `Mata kuliah dengan kode '${normalizedCode}' sudah terdaftar` });
    }
  }

  const current = courses[index];
  courses[index] = {
    ...current,
    kode: body.kode !== undefined ? body.kode.trim() : current.kode,
    nama: body.nama !== undefined ? body.nama.trim() : current.nama,
    dosen: body.dosen !== undefined ? body.dosen.trim() : current.dosen,
    semester: body.semester !== undefined ? Number(body.semester) : current.semester,
  };

  store.write('courses', courses);
  return send(res, 200, wrapV2(courses[index], { message: 'Mata kuliah berhasil diperbarui' }));
};

exports.remove = async (req, res, params) => {
  const courses = store.read('courses');
  const index = courses.findIndex((c) => String(c.id) === String(params.id));
  if (index === -1) {
    return send(res, 404, { error: `Mata kuliah dengan id '${params.id}' tidak ditemukan` });
  }

  const target = courses[index];
  const tasks = store.read('tasks');
  if (tasks.some((t) => String(t.courseId) === String(target.id))) {
    return send(res, 409, {
      error: `Mata kuliah '${target.nama}' tidak dapat dihapus karena masih digunakan oleh tugas`,
    });
  }

  const [deleted] = courses.splice(index, 1);
  store.write('courses', courses);
  return send(res, 200, wrapV2(deleted, { message: 'Mata kuliah berhasil dihapus' }));
};
