'use strict';

const store = require('./src/store');
const { hashPassword } = require('./src/auth');

const [, , username, password, role = 'mahasiswa'] = process.argv;

if (!username || !password || !['admin', 'mahasiswa'].includes(role)) {
  console.error('Penggunaan: node buat-user.js <username> <password> <admin|mahasiswa>');
  process.exit(1);
}

const users = store.read('users');
const existingIndex = users.findIndex((u) => u.username === username);
const record = {
  id: existingIndex >= 0 ? users[existingIndex].id : `user-${username}`,
  username,
  passwordHash: hashPassword(password),
  role,
};

if (existingIndex >= 0) {
  users[existingIndex] = record;
} else {
  users.push(record);
}

store.write('users', users);
console.log(`User '${username}' (${role}) berhasil disimpan ke data/users.json`);
