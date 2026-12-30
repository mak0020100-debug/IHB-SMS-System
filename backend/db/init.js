const Database=require('better-sqlite3');const path=require('path');const fs=require('fs');
const dir=__dirname;fs.mkdirSync(dir,{recursive:true});const db=new Database(path.join(dir,'sms.db'));
db.pragma('journal_mode = WAL');db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, user_code TEXT UNIQUE, name TEXT NOT NULL,email TEXT UNIQUE, password TEXT NOT NULL, role TEXT NOT NULL, station_code TEXT, department TEXT, contractor TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS stations(code TEXT PRIMARY KEY,name TEXT NOT NULL,state TEXT,category TEXT,status TEXT DEFAULT 'Operational');
CREATE TABLE IF NOT EXISTS permits(id INTEGER PRIMARY KEY,permit_no TEXT UNIQUE,type TEXT,station_code TEXT,requester_id INTEGER,requester TEXT,description TEXT,valid_from TEXT,valid_till TEXT,jsa_ref TEXT,status TEXT DEFAULT 'Pending Approval',created_at TEXT DEFAULT CURRENT_TIMESTAMP,action_by TEXT,action_note TEXT);
CREATE TABLE IF NOT EXISTS jsas(id INTEGER PRIMARY KEY,jsa_no TEXT UNIQUE,job_title TEXT,station_code TEXT,prepared_by TEXT,date TEXT,hazards TEXT,controls TEXT,tbt_conducted INTEGER DEFAULT 0,status TEXT DEFAULT 'Under Review',created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS mocs(id INTEGER PRIMARY KEY,moc_no TEXT UNIQUE,title TEXT,type TEXT,station_code TEXT,initiator TEXT,risk_level TEXT,description TEXT,status TEXT DEFAULT 'HSE Review',created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS hira(id INTEGER PRIMARY KEY,activity TEXT,hazard TEXT,station_code TEXT,risk_score INTEGER,controls TEXT,residual_risk TEXT,review_date TEXT,status TEXT DEFAULT 'Active');
CREATE TABLE IF NOT EXISTS maintenance(id INTEGER PRIMARY KEY,equipment TEXT,equipment_tag TEXT,station_code TEXT,due_date TEXT,frequency TEXT,completion INTEGER DEFAULT 0,status TEXT);
CREATE TABLE IF NOT EXISTS licences(id INTEGER PRIMARY KEY,title TEXT,authority TEXT,station_code TEXT,valid_till TEXT,days_left INTEGER,status TEXT,owner TEXT);
CREATE TABLE IF NOT EXISTS audits(id INTEGER PRIMARY KEY,audit_type TEXT,station_code TEXT,audit_date TEXT,findings INTEGER,open_actions INTEGER,overdue INTEGER,status TEXT,owner TEXT);
CREATE TABLE IF NOT EXISTS near_miss(id INTEGER PRIMARY KEY,nm_no TEXT UNIQUE,title TEXT,station_code TEXT,reported_by TEXT,reported_on TEXT,severity TEXT,description TEXT,status TEXT DEFAULT 'Investigation',root_cause TEXT,corrective_action TEXT);
CREATE TABLE IF NOT EXISTS daily_hse(id INTEGER PRIMARY KEY,station_code TEXT,report_date TEXT,manpower INTEGER,ptw_issued INTEGER,observations INTEGER,inspections INTEGER,submitted_by TEXT,remarks TEXT);
CREATE TABLE IF NOT EXISTS courses(id INTEGER PRIMARY KEY,title TEXT,category TEXT,duration TEXT,progress INTEGER DEFAULT 0,mandatory INTEGER DEFAULT 0,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS trainings(id INTEGER PRIMARY KEY,course TEXT,person TEXT,station_code TEXT,scheduled_date TEXT,status TEXT,trainer TEXT);
CREATE TABLE IF NOT EXISTS quiz_attempts(id INTEGER PRIMARY KEY,user_id INTEGER,user_name TEXT,score INTEGER,total INTEGER,submitted_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS documents(id INTEGER PRIMARY KEY,title TEXT,type TEXT,version TEXT,updated_at TEXT,category TEXT);
CREATE TABLE IF NOT EXISTS alerts(id INTEGER PRIMARY KEY,title TEXT,message TEXT,severity TEXT,audience TEXT,station_code TEXT,created_by TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS masters(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS activity_log(id INTEGER PRIMARY KEY,actor TEXT,action TEXT,entity TEXT,entity_id TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP);
`);
const count=()=>db.prepare('SELECT COUNT(*) n FROM stations').get().n;if(count()===0){
 const stations=[
 ['STN-KDL','Kandla Terminal','Gujarat','Terminal'],['STN-PS01','Viramgam Pumping Station','Gujarat','Pumping'],['STN-PS02','Palanpur Pumping Station','Gujarat','Pumping'],['STN-PS03','Ratlam IP Station','Madhya Pradesh','Pumping'],['STN-PS04','Bina Receipt/Pumping Station','Madhya Pradesh','Pumping'],['STN-DS-UNN','Unnao Delivery Station','Uttar Pradesh','Delivery'],['STN-DS-GKP','Gorakhpur Terminal','Uttar Pradesh','Terminal'],['STN-ROW-GJ','ROW Section - Gujarat','Gujarat','ROW'],['STN-ROW-MP','ROW Section - Madhya Pradesh','Madhya Pradesh','ROW'],['STN-ROW-UP','ROW Section - Uttar Pradesh','Uttar Pradesh','ROW'],['STN-HO','Head Office','Delhi','Corporate']];
 const ins=db.prepare('INSERT INTO stations VALUES(?,?,?,?,?)');stations.forEach(x=>ins.run(...x,'Operational'));
 const roles=['Admin','HSE Manager','HSE Officer','Station In-charge','Supervisor','Worker / Contractor'];
 const users=[
 ['U001','Vikram Singh','vikram.singh@ihb.co.in','Admin','STN-HO','Corporate'],['U002','Dr. Meena Sharma','meena.sharma@ihb.co.in','HSE Manager','STN-HO','HSE'],['U003','Rahul Sharma','rahul.sharma@ihb.co.in','HSE Officer','STN-KDL','HSE'],['U004','Priya Desai','priya.desai@ihb.co.in','HSE Officer','STN-PS03','HSE'],['U005','Amit Patel','amit.patel@ihb.co.in','Station In-charge','STN-PS03','Operations'],['U006','Suresh Joshi','suresh.joshi@ihb.co.in','Supervisor','STN-PS01','Maintenance'],['U007','Deepak Verma','deepak.verma@ihb.co.in','Supervisor','STN-KDL','Operations'],['U008','Raju Kumar','raju@contractor.in','Worker / Contractor','STN-KDL','Contractor'],['U009','Neha Gupta','neha.gupta@ihb.co.in','Worker / Contractor','STN-PS03','Contractor'],['U010','Arvind Yadav','arvind@contractor.in','Worker / Contractor','STN-PS01','Contractor'],['U011','Kavita Rao','kavita.rao@ihb.co.in','Station In-charge','STN-KDL','Operations'],['U012','Manoj Tiwari','manoj.tiwari@ihb.co.in','Supervisor','STN-DS-GKP','Operations'],['U013','Farhan Ali','farhan.ali@ihb.co.in','HSE Officer','STN-DS-UNN','HSE'],['U014','Ritika Singh','ritika.singh@ihb.co.in','Station In-charge','STN-DS-GKP','Operations'],['U015','Sanjay Mishra','sanjay@contractor.in','Worker / Contractor','STN-DS-GKP','Contractor'],['U016','Pooja Nair','pooja.nair@ihb.co.in','Supervisor','STN-PS04','Maintenance']];
 const ui=db.prepare('INSERT INTO users(user_code,name,email,password,role,station_code,department,active) VALUES(?,?,?,?,?,?,?,1)');
 users.forEach(u=>ui.run(u[0],u[1],u[2],'ihb123',u[3],u[4],u[5]));
 const types=['Hot Work','Cold Work','Confined Space','Excavation','Electrical','Height Work','Lifting','Isolation','Radiography','General'];
 const hazards=['Flammable vapour','Stored pressure','Electrical energy','Confined atmosphere','Working at height','Vehicle movement','Manual handling','Hot surface'];
 const equipment=['PSV-VRG-104A','ESD-KDL-021','PUMP-PS03-02','FIRE-PUMP-KDL-01','VLV-BINA-118','COMP-PS01-04'];
 const licences=['Petroleum Storage Licence','Factory Licence','Environmental Clearance','Fire NOC','PESO Pipeline Approval','Electrical Inspector Approval'];
 const masterData={roles,permit_types:types,hazards,equipment,licences,trainings:['Permit to Work','Gas Testing','Working at Height','Confined Space Entry','Fire Watch'],departments:['Operations','Maintenance','HSE','Projects','Corporate'],contractors:['Apex Industrial Services','Shakti Engineering','KGPL O&M Services'],doc_categories:['Procedure','Manual','Guideline','Circular','Emergency Plan'],alert_types:['Safety Alert','Emergency','Weather','Operational'],shifts:['A','B','C','General']};
 Object.entries(masterData).forEach(([k,v])=>db.prepare('INSERT INTO masters VALUES(?,?)').run(k,JSON.stringify(v)));
 db.prepare('INSERT INTO masters VALUES(?,?)').run('risk_matrix',JSON.stringify({formula:'Likelihood × Severity',likelihood:[1,2,3,4,5],severity:[1,2,3,4,5]}));
 const stationsCodes=stations.map(x=>x[0]),rand=(a)=>a[Math.floor(Math.random()*a.length)],date=(offset)=>{let d=new Date('2026-12-30T12:00:00');d.setDate(d.getDate()+offset);return d.toISOString().slice(0,10)};
 const permitIns=db.prepare('INSERT INTO permits(permit_no,type,station_code,requester_id,requester,description,valid_from,valid_till,status) VALUES(?,?,?,?,?,?,?,?,?)');
 for(let i=1;i<=24;i++){let u=users[(i%users.length)],st=u[4],status=['Active','Pending Approval','Closed','Rejected'][i%4];permitIns.run(`WP-KGPL-2026-${String(i).padStart(4,'0')}`,rand(types),st,users.indexOf(u)+1,u[1],['Pump seal replacement','Pipeline ROW excavation','ESD valve inspection','Electrical panel maintenance','Fire water line repair'][i%5],date(-i%15),date(i%10),status);}
 const jsaIns=db.prepare('INSERT INTO jsas(jsa_no,job_title,station_code,prepared_by,date,hazards,controls,tbt_conducted,status) VALUES(?,?,?,?,?,?,?,?,?)');
 for(let i=1;i<=15;i++)jsaIns.run(`JSA-2026-${String(i).padStart(3,'0')}`,['Pump maintenance','Hot work on support','Electrical isolation','ROW excavation','Confined space inspection'][i%5],stationsCodes[i%7],users[i%users.length][1],date(-i),rand(hazards), 'Permit, isolation, gas test, PPE and emergency standby',i%3?1:0,i%4?'Approved':'Under Review');
 const mocIns=db.prepare('INSERT INTO mocs(moc_no,title,type,station_code,initiator,risk_level,description,status) VALUES(?,?,?,?,?,?,?,?)');
 for(let i=1;i<=8;i++)mocIns.run(`MOC-2026-${String(i).padStart(3,'0')}`,['ESD logic modification','Temporary interlock bypass','Pump seal material change'][i%3],i%2?'Technical':'Temporary Bypass',stationsCodes[i%7],users[i][1],i%3?'High':'Medium','Engineering review, risk assessment and compensatory measures required',i%3?'HSE Review':'Approved');
 const hiraIns=db.prepare('INSERT INTO hira(activity,hazard,station_code,risk_score,controls,residual_risk,review_date) VALUES(?,?,?,?,?,?,?)');
 for(let i=0;i<16;i++)hiraIns.run(['Pipeline excavation','Pump maintenance','Tank truck loading','Electrical isolation'][i%4],rand(hazards),stationsCodes[i%7],5+(i%5)*4,'PTW, JSA, gas test, barricading and PPE',i%3?'Medium':'Low',date(30+i));
 const mi=db.prepare('INSERT INTO maintenance(equipment,equipment_tag,station_code,due_date,frequency,completion,status) VALUES(?,?,?,?,?,?,?)');
 for(let i=0;i<14;i++)mi.run(['Pressure Safety Valve','ESD Valve','Mainline Pump','Fire Water Pump'][i%4],rand(equipment),stationsCodes[i%7],date(i-5),'Monthly',i%4===0?55:100,i%4===0?'Overdue':i%3===0?'Due Soon':'On Track');
 const li=db.prepare('INSERT INTO licences(title,authority,station_code,valid_till,days_left,status,owner) VALUES(?,?,?,?,?,?,?)');
 licences.forEach((x,i)=>li.run(x,['PESO','State Factory Department','MoEFCC','State Fire Services'][i%4],stationsCodes[i%7],date([12,47,120,-8,240,75][i]),[12,47,120,-8,240,75][i],[12,47,120,-8,240,75][i]<0?'Expired':[12,47,120,-8,240,75][i]<60?'Renewal Due':'Valid','HSE'));
 const ai=db.prepare('INSERT INTO audits(audit_type,station_code,audit_date,findings,open_actions,overdue,status,owner) VALUES(?,?,?,?,?,?,?,?)');
 for(let i=0;i<9;i++)ai.run(['Internal HSE Audit','PESO Compliance Audit','Fire & Emergency Audit'][i%3],stationsCodes[i%7],date(-i*9),4+i%4,3+i%3,i%3,'Open','HSE Officer');
 const ni=db.prepare('INSERT INTO near_miss(nm_no,title,station_code,reported_by,reported_on,severity,description,status) VALUES(?,?,?,?,?,?,?,?)');
 for(let i=1;i<=12;i++)ni.run(`NM-2026-${String(i).padStart(3,'0')}`,['Gas detector alarm during welding','Trip hazard near pump bay','Unsecured lifting sling','Minor LPG odour observation'][i%4],stationsCodes[i%7],users[i][1],date(-i*2),i%4?'Medium':'High','Unsafe condition observed; area secured and supervisor informed',i%3?'Investigation':'Closed');
 const dhi=db.prepare('INSERT INTO daily_hse(station_code,report_date,manpower,ptw_issued,observations,inspections,submitted_by,remarks) VALUES(?,?,?,?,?,?,?,?)');
 stationsCodes.slice(0,7).forEach((s,i)=>dhi.run(s,date(0),40+i*7,3+i,2+i,4+i,users[i][1],'Routine shift HSE update'));
 const ci=db.prepare('INSERT INTO courses(title,category,duration,progress,mandatory,active) VALUES(?,?,?,?,?,1)');
 [['KGPL PTW Essentials','Safe Work','45 min',70,1],['Gas Testing & LEL Awareness','Process Safety','35 min',100,1],['Working at Height','Work at Height','50 min',30,1],['Confined Space Entry','Process Safety','60 min',0,1],['Emergency Response & Fire Safety','Emergency','40 min',55,0]].forEach(x=>ci.run(...x));
 const ti=db.prepare('INSERT INTO trainings(course,person,station_code,scheduled_date,status,trainer) VALUES(?,?,?,?,?,?)');
 for(let i=0;i<14;i++)ti.run(['Gas Testing','Permit to Work','Working at Height'][i%3],users[i][1],users[i][4],date(i-4),i%3?'Completed':'Scheduled','HSE Training Cell');
 const di=db.prepare('INSERT INTO documents(title,type,version,updated_at,category) VALUES(?,?,?,?,?)');
 [['Work Permit Procedure','Procedure','Rev. 3.0',date(-15),'Procedure'],['IHB HSE Policy','Manual','Rev. 4.0',date(-10),'Manual'],['Pipeline Safety Circular','Circular','Rev. 2.0',date(-6),'Circular'],['Contractor HSE Guidelines','Guideline','Rev. 1.0',date(-3),'Guideline'],['Emergency Response Plan','Plan','Rev. 2.0',date(-1),'Emergency Plan']].forEach(x=>di.run(...x));
 const al=db.prepare('INSERT INTO alerts(title,message,severity,audience,station_code,created_by) VALUES(?,?,?,?,?,?)');
 [['MOC Review Pending','Temporary bypass of ESD interlock awaiting HSE review','High','HSE Manager','STN-PS03','Dr. Meena Sharma'],['Daily HSE Report Submitted','All station reports received for previous shift','Info','All Users','', 'System'],['Licence Expiring Soon','Petroleum Storage Licence renewal required','Medium','HSE Officer','STN-KDL','System'],['Safety Stand-down','Review safe lifting practices before next shift','High','All Users','', 'HSE Manager']].forEach(x=>al.run(...x));
 db.prepare("INSERT OR REPLACE INTO masters VALUES('kpis',?)").run(JSON.stringify({accident_free_days:1247}));
}
console.log('SQLite database initialised and seeded at',path.join(dir,'sms.db'));db.close();
