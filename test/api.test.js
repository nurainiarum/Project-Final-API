'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { validateTask, validateCourse, VALID_STATUSES } = require('../src/validate');

const tasksPath = path.join(__dirname, '..', 'data', 'tasks.json');
const coursesPath = path.join(__dirname, '..', 'data', 'courses.json');

test('1. Validasi keberadaan file database tasks.json dan courses.json', () => {
  assert.equal(fs.existsSync(tasksPath), true);
  assert.equal(fs.existsSync(coursesPath), true);
});

test('2. Validasi format data tasks.json dan courses.json adalah Array JSON', () => {
  const tasks = JSON.parse(fs.readFileSync(tasksPath, 'utf8'));
  const courses = JSON.parse(fs.readFileSync(coursesPath, 'utf8'));
  assert.equal(Array.isArray(tasks), true);
  assert.equal(Array.isArray(courses), true);
  assert.ok(tasks.length > 0);
  assert.ok(courses.length > 0);
});

test('3. Validasi field wajib pada setiap task dan status sesuai enum', () => {
  const tasks = JSON.parse(fs.readFileSync(tasksPath, 'utf8'));
  const mandatoryFields = ['id', 'courseId', 'ownerId', 'title', 'priority', 'status'];
  for (const item of tasks) {
    for (const field of mandatoryFields) {
      assert.ok(item[field] !== undefined, `Field "${field}" wajib ada`);
    }
    assert.ok(VALID_STATUSES.includes(item.status));
  }
});

test('4. Validasi input task dan course menolak data tidak valid', () => {
  assert.ok(validateTask({ courseId: 1 }).length > 0);
  assert.ok(validateTask({ title: 'Valid', courseId: 99999 }).some((e) => e.includes('courseId')));
  assert.ok(validateCourse({ kode: '', nama: 'Test', dosen: 'Dosen', semester: 0 }).length >= 2);
});
