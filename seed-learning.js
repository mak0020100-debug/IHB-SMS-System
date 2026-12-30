const Database = require("better-sqlite3");
const db = new Database("./backend/db/sms.db");

const courses = [
  ["LPG Pipeline Safety Awareness", "Pipeline Safety", "35 min", 100, 1],
  ["Permit to Work (PTW) Essentials", "Safe Work", "45 min", 70, 1],
  ["Gas Testing and LEL Awareness", "Process Safety", "30 min", 100, 1],
  ["Fire Prevention and Emergency Response", "Emergency Response", "40 min", 65, 1],
  ["Confined Space Entry Safety", "Process Safety", "50 min", 0, 1],
  ["Working at Height and Fall Protection", "Work at Height", "35 min", 40, 1],
  ["Electrical Isolation and LOTO", "Electrical Safety", "45 min", 80, 1],
  ["PPE Selection and Safe Usage", "General HSE", "20 min", 100, 0],
  ["Pipeline ROW Excavation Safety", "Pipeline Safety", "30 min", 25, 1],
  ["Incident and Near-Miss Reporting", "Incident Management", "25 min", 60, 1],
  ["Safe Lifting and Material Handling", "Mechanical Safety", "30 min", 0, 0],
  ["First Aid and Basic Life Support", "Emergency Response", "45 min", 0, 0]
];

const trainings = [
  ["Gas Testing and LEL Awareness", "Rahul Sharma", "STN-KDL", "2026-12-31", "Completed", "Dr. Meena Sharma"],
  ["Permit to Work (PTW) Essentials", "Amit Patel", "STN-PS03", "2027-01-02", "Scheduled", "Rahul Sharma"],
  ["Working at Height", "Suresh Joshi", "STN-PS01", "2027-01-03", "Scheduled", "HSE Training Cell"],
  ["Confined Space Entry Safety", "Raju Kumar", "STN-KDL", "2027-01-04", "Pending", "Dr. Meena Sharma"],
  ["Fire Prevention and Emergency Response", "Kavita Rao", "STN-KDL", "2027-01-05", "Scheduled", "HSE Training Cell"],
  ["Electrical Isolation and LOTO", "Priya Desai", "STN-PS03", "2027-01-06", "Completed", "Rahul Sharma"],
  ["Pipeline ROW Excavation Safety", "Farhan Ali", "STN-DS-UNN", "2027-01-07", "Scheduled", "HSE Training Cell"],
  ["PPE Selection and Safe Usage", "Neha Gupta", "STN-PS03", "2027-01-08", "Completed", "Amit Patel"],
  ["Safe Lifting and Material Handling", "Manoj Tiwari", "STN-DS-GKP", "2027-01-09", "Scheduled", "HSE Training Cell"],
  ["Incident and Near-Miss Reporting", "Deepak Verma", "STN-KDL", "2027-01-10", "Pending", "Dr. Meena Sharma"],
  ["First Aid and Basic Life Support", "Pooja Nair", "STN-PS04", "2027-01-11", "Scheduled", "HSE Training Cell"],
  ["Gas Testing and LEL Awareness", "Arvind Yadav", "STN-PS01", "2027-01-12", "Completed", "Rahul Sharma"],
  ["Permit to Work (PTW) Essentials", "Sanjay Mishra", "STN-DS-GKP", "2027-01-13", "Scheduled", "Dr. Meena Sharma"],
  ["Fire Prevention and Emergency Response", "Ritika Singh", "STN-DS-GKP", "2027-01-14", "Pending", "HSE Training Cell"]
];

const documents = [
  ["KGPL HSE Management System Manual", "Manual", "Rev. 1.0", "2026-12-20", "Manual"],
  ["LPG Pipeline Emergency Response Plan", "Emergency Plan", "Rev. 2.0", "2026-12-22", "Emergency Plan"],
  ["Permit to Work Procedure", "Procedure", "Rev. 3.0", "2026-12-18", "Procedure"],
  ["Gas Testing and Atmospheric Monitoring Guidelines", "Guideline", "Rev. 1.0", "2026-12-19", "Guideline"],
  ["Confined Space Entry Safety Procedure", "Procedure", "Rev. 2.0", "2026-12-21", "Procedure"],
  ["Working at Height Safety Guidelines", "Guideline", "Rev. 1.0", "2026-12-23", "Guideline"],
  ["LOTO and Electrical Isolation Procedure", "Procedure", "Rev. 2.0", "2026-12-24", "Procedure"],
  ["Contractor HSE Safety Requirements", "Manual", "Rev. 1.0", "2026-12-25", "Manual"],
  ["Near-Miss and Incident Reporting Circular", "Circular", "Circular 04/2026", "2026-12-26", "Circular"],
  ["Pipeline ROW Excavation Safety Circular", "Circular", "Circular 05/2026", "2026-12-27", "Circular"],
  ["Fire Prevention and Hot Work Guidelines", "Guideline", "Rev. 2.0", "2026-12-28", "Guideline"],
  ["PPE Standards for Operations and Maintenance", "Guideline", "Rev. 1.0", "2026-12-29", "Guideline"]
];

const quizScores = [
  ["Vikram Singh", 4, 4],
  ["Dr. Meena Sharma", 4, 4],
  ["Rahul Sharma", 3, 4],
  ["Priya Desai", 4, 4],
  ["Amit Patel", 3, 4],
  ["Suresh Joshi", 2, 4],
  ["Deepak Verma", 3, 4],
  ["Raju Kumar", 2, 4],
  ["Neha Gupta", 4, 4],
  ["Arvind Yadav", 3, 4],
  ["Kavita Rao", 4, 4],
  ["Manoj Tiwari", 3, 4],
  ["Farhan Ali", 2, 4],
  ["Ritika Singh", 4, 4],
  ["Sanjay Mishra", 3, 4],
  ["Pooja Nair", 4, 4]
];

const result = db.transaction(() => {
  let added = { courses: 0, trainings: 0, documents: 0, quizAttempts: 0 };

  for (const x of courses) {
    const exists = db.prepare("SELECT id FROM courses WHERE title=?").get(x[0]);
    if (!exists) {
      db.prepare("INSERT INTO courses(title,category,duration,progress,mandatory,active) VALUES(?,?,?,?,?,1)").run(...x);
      added.courses++;
    }
  }

  for (const x of trainings) {
    const exists = db.prepare("SELECT id FROM trainings WHERE course=? AND person=? AND scheduled_date=?").get(x[0], x[1], x[3]);
    if (!exists) {
      db.prepare("INSERT INTO trainings(course,person,station_code,scheduled_date,status,trainer) VALUES(?,?,?,?,?,?)").run(...x);
      added.trainings++;
    }
  }

  for (const x of documents) {
    const exists = db.prepare("SELECT id FROM documents WHERE title=? AND version=?").get(x[0], x[2]);
    if (!exists) {
      db.prepare("INSERT INTO documents(title,type,version,updated_at,category) VALUES(?,?,?,?,?)").run(...x);
      added.documents++;
    }
  }

  for (const x of quizScores) {
    const user = db.prepare("SELECT id FROM users WHERE name=?").get(x[0]);
    if (!user) continue;
    const exists = db.prepare("SELECT id FROM quiz_attempts WHERE user_id=? AND score=? AND total=? AND date(submitted_at)=date('now')").get(user.id, x[1], x[2]);
    if (!exists) {
      db.prepare("INSERT INTO quiz_attempts(user_id,user_name,score,total) VALUES(?,?,?,?)").run(user.id, x[0], x[1], x[2]);
      added.quizAttempts++;
    }
  }

  return added;
})();

console.log("\nLearning & Development demo data added:");
console.table(result);
console.log("\nCurrent record totals:");
for (const table of ["courses", "trainings", "documents", "quiz_attempts"]) {
  console.log(table + ":", db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get().total);
}
db.close();
