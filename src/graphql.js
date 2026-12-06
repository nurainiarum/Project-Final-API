'use strict';

const {
  GraphQLID,
  GraphQLInt,
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLSchema,
  GraphQLString,
  graphql,
  printSchema,
} = require('graphql');
const store = require('./store');
const { authenticate, requireRole } = require('./middleware');
const { createTask } = require('./task-service');
const { readBody, send } = require('./http-utils');
const { extractDeadlineDate } = require('./validate');

let CourseType;
let TaskType;

CourseType = new GraphQLObjectType({
  name: 'Course',
  fields: () => ({
    id: { type: GraphQLID },
    kode: { type: GraphQLString },
    nama: { type: GraphQLString },
    dosen: { type: GraphQLString },
    semester: { type: GraphQLInt },
    tasks: {
      type: new GraphQLList(TaskType),
      resolve: (course, _, ctx) =>
        store
          .read('tasks')
          .filter(
            (task) =>
              String(task.courseId) === String(course.id) &&
              (ctx.role === 'admin' || String(task.ownerId) === String(ctx.userId))
          ),
    },
  }),
});

TaskType = new GraphQLObjectType({
  name: 'Task',
  fields: () => ({
    id: { type: GraphQLID },
    courseId: { type: GraphQLInt },
    ownerId: { type: GraphQLString },
    title: { type: GraphQLString },
    description: { type: GraphQLString },
    status: { type: GraphQLString },
    priority: { type: GraphQLString },
    deadline: {
      type: GraphQLString,
      resolve: (task) => extractDeadlineDate(task.deadline),
    },
    tags: { type: new GraphQLList(GraphQLString) },
    course: {
      type: CourseType,
      resolve: (task) =>
        store.read('courses').find((c) => String(c.id) === String(task.courseId)) || null,
    },
  }),
});

const QueryType = new GraphQLObjectType({
  name: 'Query',
  fields: {
    tasks: {
      type: new GraphQLList(TaskType),
      args: { status: { type: GraphQLString } },
      resolve: (_, { status }, ctx) => {
        let tasks = store.read('tasks');
        if (ctx.role !== 'admin') {
          tasks = tasks.filter((t) => String(t.ownerId) === String(ctx.userId));
        }
        if (status !== undefined && status !== null) {
          tasks = tasks.filter((t) => t.status === status);
        }
        return tasks;
      },
    },
    task: {
      type: TaskType,
      args: { id: { type: new GraphQLNonNull(GraphQLID) } },
      resolve: (_, { id }, ctx) => {
        const task = store.read('tasks').find((t) => String(t.id) === String(id));
        if (!task) return null;
        if (ctx.role !== 'admin' && String(task.ownerId) !== String(ctx.userId)) {
          return null;
        }
        return task;
      },
    },
    courses: {
      type: new GraphQLList(CourseType),
      resolve: () => store.read('courses'),
    },
  },
});

const MutationType = new GraphQLObjectType({
  name: 'Mutation',
  fields: {
    createTask: {
      type: TaskType,
      args: {
        courseId: { type: new GraphQLNonNull(GraphQLID) },
        title: { type: new GraphQLNonNull(GraphQLString) },
        description: { type: GraphQLString },
        priority: { type: GraphQLString },
        deadline: { type: GraphQLString },
      },
      resolve: (_, args, ctx) => {
        requireRole(ctx, ['admin', 'mahasiswa']);
        return createTask(args, ctx.userId);
      },
    },
  },
});

const schema = new GraphQLSchema({
  query: QueryType,
  mutation: MutationType,
});

async function handle(req, res, params, ctx) {
  let body;
  try {
    body = await readBody(req);
  } catch {
    return send(res, 400, { error: 'JSON tidak valid' });
  }

  if (!body || typeof body.query !== 'string' || !body.query.trim()) {
    return send(res, 400, { error: 'Field query GraphQL wajib berupa teks' });
  }

  if (!ctx || !ctx.userId || !ctx.role) {
    try {
      ctx = authenticate(req);
    } catch (err) {
      return send(res, err.status || 401, { error: err.message });
    }
  }

  const result = await graphql({
    schema,
    source: body.query,
    rootValue: {},
    contextValue: ctx,
    variableValues: body.variables,
    operationName: body.operationName,
  });

  return send(res, 200, result);
}

module.exports = {
  schema,
  schemaSDL: printSchema(schema),
  handle,
};
