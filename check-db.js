const Database = require('better-sqlite3');

const db = new Database('./backend/db/sms.db');

console.log('\n--- DATABASE TABLES ---');
console.log(
  db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
);

console.log('\n--- PERMIT COUNT ---');
console.log(db.prepare('SELECT COUNT(*) AS total FROM permits').get());

console.log('\n--- USER COUNT ---');
console.log(db.prepare('SELECT COUNT(*) AS total FROM users').get());

db.close();
