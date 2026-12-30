const Database = require('better-sqlite3');
const db = new Database('./backend/db/sms.db');

function test(name, fn) {
  try {
    console.log('\nPASS:', name);
    console.log(fn());
  } catch (e) {
    console.log('\nFAILED:', name);
    console.log(e.message);
  }
}

test('Station records', () =>
  db.prepare('SELECT * FROM stations').all()
);

test('Dashboard station filter', () =>
  db.prepare('SELECT * FROM stations WHERE category IN ("Terminal","Pumping","Delivery")').all()
);

test('Permit records', () =>
  db.prepare('SELECT * FROM permits').all().length
);

test('Near miss records', () =>
  db.prepare('SELECT * FROM near_miss').all().length
);

test('Audit records', () =>
  db.prepare('SELECT * FROM audits').all().length
);

test('Station manpower calculation', () =>
  db.prepare('SELECT COALESCE(SUM(manpower),0) n FROM daily_hse WHERE station_code=?')
    .get(db.prepare('SELECT code FROM stations LIMIT 1').get().code)
);

console.log('\n--- COLUMN STRUCTURE ---');
for (const table of ['stations','daily_hse','permits','near_miss','audits']) {
  console.log(table, db.prepare(`PRAGMA table_info(${table})`).all().map(x => x.name));
}

db.close();
