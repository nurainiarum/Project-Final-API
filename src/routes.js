'use strict';

const router = require('./router');
const auth = require('./handlers/auth');
const courses = require('./handlers/courses');
const tasks = require('./handlers/tasks');
const graphql = require('./graphql');

router.add('POST', '/graphql', graphql.handle);
router.add('POST', '/v2/auth/login', auth.login);

router.add('GET', '/v2/courses', courses.list);
router.add('GET', '/v2/courses/:id', courses.getById);
router.add('POST', '/v2/courses', courses.create);
router.add('PUT', '/v2/courses/:id', courses.update);
router.add('DELETE', '/v2/courses/:id', courses.remove);

router.add('GET', '/v2/tasks', tasks.list);
router.add('GET', '/v2/tasks/:id', tasks.getById);
router.add('GET', '/v2/tasks/:id/deadline-info', tasks.deadlineInfo);
router.add('POST', '/v2/tasks', tasks.create);
router.add('PUT', '/v2/tasks/:id', tasks.update);
router.add('DELETE', '/v2/tasks/:id', tasks.remove);
