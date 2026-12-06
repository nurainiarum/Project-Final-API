'use strict';

const store = require('../store');
const { send, readBody } = require('../http-utils');
const { extractDeadlineDate, validateTask } = require('../validate');
const { createTask, TaskValidationError } = require('../task-service');
const { getHoliday, getWeather } = require('../external');

function filterTasks(req) {
  const urlObj = new URL(req.url, 'http://localhost');
  const status = urlObj.searchParams.get('status');
  const priority = urlObj.searchParams.get('priority');
  const courseId = urlObj.searchParams.get('courseId');

  let result = store.read('tasks');
  if (status) result = result.filter((t) => t.status === status);
  if (priority) result = result.filter((t) => t.priority === priority);
  if (courseId) result = result.filter((t) => String(t.courseId) === String(courseId));

  return {
    result,
    filters: {
      status: status || null,
      priority: priority || null,
      courseId: courseId || null,
    },
  };
}

exports.filterTasks = filterTasks;

exports.list = async (req, res) => {
  const { result, filters } = filterTasks(req);
  return send(res, 200, {
    data: result,
    total: result.length,
    filters,
  });
};

exports.getById = async (req, res, params) => {
  const task = store.read('tasks').find((t) => t.id === params.id);
  if (!task) {
    return send(res, 404, { error: `Tugas dengan id '${params.id}' tidak ditemukan` });
  }
  return send(res, 200, { data: task });
};

/**
 * GET /v2/tasks/:id/deadline-info — menggabungkan Nager.Date (hari libur) dan Open-Meteo (cuaca Palu).
 */
exports.deadlineInfo = async (req, res, params) => {
  const task = store.read('tasks').find((t) => t.id === params.id);
  if (!task) {
    return send(res, 404, { error: `Tugas dengan id '${params.id}' tidak ditemukan` });
  }

  const dateStr = extractDeadlineDate(task.deadline);
  const [holiday, weather] = await Promise.all([
    getHoliday(dateStr),
    getWeather(dateStr),
  ]);

  return send(res, 200, {
    data: {
      taskId: task.id,
      title: task.title,
      deadline: dateStr,
      holiday,
      weather,
      sources: [
        'Nager.Date Public Holiday API (https://date.nager.at)',
        'Open-Meteo Weather Forecast API (https://open-meteo.com)',
      ],
    },
  });
};

exports.create = async (req, res, params, ctx) => {
  let body;
  try {
    body = await readBody(req);
  } catch {
    return send(res, 400, { error: 'JSON tidak valid' });
  }

  let newTask;
  try {
    const ownerId = (ctx && ctx.userId) || body.ownerId;
    newTask = createTask(body, ownerId);
  } catch (err) {
    if (err instanceof TaskValidationError) {
      return send(res, 400, { error: err.message });
    }
    throw err;
  }

  return send(res, 201, { data: newTask }, { Location: `/v2/tasks/${newTask.id}` });
};

exports.update = async (req, res, params, ctx) => {
  let body;
  try {
    body = await readBody(req);
  } catch {
    return send(res, 400, { error: 'JSON tidak valid' });
  }

  const tasks = store.read('tasks');
  const index = tasks.findIndex((t) => t.id === params.id);
  if (index === -1) {
    return send(res, 404, { error: `Tugas dengan id '${params.id}' tidak ditemukan` });
  }

  const current = tasks[index];
  if (ctx && ctx.role === 'mahasiswa' && String(current.ownerId) !== String(ctx.userId)) {
    return send(res, 403, { error: 'Anda tidak berhak mengubah tugas milik pengguna lain' });
  }

  const errors = validateTask(body, true);
  if (errors.length) {
    return send(res, 400, { error: errors.join('; ') });
  }

  let nextCourseId = current.courseId;
  if (body.courseId !== undefined) {
    const course = store.read('courses').find((c) => String(c.id) === String(body.courseId));
    nextCourseId = course.id;
  }

  tasks[index] = {
    ...current,
    courseId: nextCourseId,
    title: body.title !== undefined ? body.title.trim() : current.title,
    description:
      body.description !== undefined && typeof body.description === 'string'
        ? body.description.trim()
        : current.description,
    priority: body.priority !== undefined ? body.priority : current.priority,
    status: body.status !== undefined ? body.status : current.status,
    deadline:
      body.deadline !== undefined ? extractDeadlineDate(body.deadline) : current.deadline,
    tags: body.tags !== undefined ? body.tags : current.tags,
    updatedAt: new Date().toISOString(),
  };

  store.write('tasks', tasks);
  return send(res, 200, { data: tasks[index] });
};

exports.remove = async (req, res, params) => {
  const tasks = store.read('tasks');
  const index = tasks.findIndex((t) => t.id === params.id);
  if (index === -1) {
    return send(res, 404, { error: `Tugas dengan id '${params.id}' tidak ditemukan` });
  }

  const [deleted] = tasks.splice(index, 1);
  store.write('tasks', tasks);
  return send(res, 200, { message: 'Tugas berhasil dihapus', data: deleted });
};
