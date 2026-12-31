const express=require('express'),path=require('path'),Database=require('better-sqlite3'),helmet=require('helmet'),rateLimit=require('express-rate-limit');
const {issue,auth,allow,revoke}=require('./middleware/auth');
const app=express(),PORT=process.env.PORT||3000,dbFile=process.env.DB_PATH||path.join(__dirname,'db','sms.db');
// Self-heal a fresh or uninitialised checkout: initialise SQLite before registering routes.
require('fs').mkdirSync(path.dirname(dbFile),{recursive:true});
let probe=new Database(dbFile);let hasUsers=false;try{probe.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='users'").get() && (hasUsers=true)}catch{}probe.close();
if(!hasUsers){console.log('[SMS] Database schema missing; running first-time initialisation.');require('./db/init');}
const db=new Database(dbFile);
db.pragma('foreign_keys=ON');
// V16 PTW schema migration: additive only; existing V15 records are retained.
db.exec(`
CREATE TABLE IF NOT EXISTS ptw_assessments (
 id INTEGER PRIMARY KEY, permit_id INTEGER NOT NULL UNIQUE REFERENCES permits(id) ON DELETE CASCADE,
 job_location TEXT, contractor TEXT, equipment_tag TEXT, work_scope TEXT,
 hazards_json TEXT NOT NULL DEFAULT '[]', jsa_id INTEGER REFERENCES jsas(id), hira_id INTEGER REFERENCES hira(id),
 gas_test_required INTEGER DEFAULT 0, gas_test_reading REAL, gas_test_unit TEXT DEFAULT '%LEL', gas_test_by TEXT, gas_test_at TEXT,
 ppe_json TEXT NOT NULL DEFAULT '[]', loto_required INTEGER DEFAULT 0, loto_details TEXT,
 barricading INTEGER DEFAULT 0, emergency_ready INTEGER DEFAULT 0, hse_observation TEXT,
 review_by TEXT, review_at TEXT, approval_by TEXT, approval_at TEXT,
 started_at TEXT, completed_by TEXT, completed_at TEXT, closed_by TEXT, closed_at TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS ptw_events (
 id INTEGER PRIMARY KEY, permit_id INTEGER NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL, notes TEXT, progress INTEGER, gas_test_reading REAL, gas_test_unit TEXT,
 actor_id INTEGER, actor_name TEXT, actor_role TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS ptw_hazard_links (
 id INTEGER PRIMARY KEY, permit_id INTEGER NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
 hazard_name TEXT NOT NULL, control_measure TEXT NOT NULL
);
INSERT OR IGNORE INTO masters(key,value) VALUES('ptw_approval_roles','["Admin","HSE Manager","Station In-charge"]');
`);
db.exec(`
CREATE TABLE IF NOT EXISTS jsa_work_steps (
 id INTEGER PRIMARY KEY, jsa_id INTEGER NOT NULL REFERENCES jsas(id) ON DELETE CASCADE,
 step_order INTEGER NOT NULL, step_title TEXT NOT NULL, hazard TEXT NOT NULL,
 consequence TEXT, likelihood INTEGER NOT NULL, severity INTEGER NOT NULL,
 initial_score INTEGER NOT NULL, control_measure TEXT NOT NULL,
 residual_likelihood INTEGER, residual_severity INTEGER, residual_score INTEGER,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS jsa_tbt_sessions (
 id INTEGER PRIMARY KEY, jsa_id INTEGER NOT NULL REFERENCES jsas(id) ON DELETE CASCADE,
 topic TEXT NOT NULL, conducted_by TEXT NOT NULL, confirmed INTEGER NOT NULL DEFAULT 0,
 conducted_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS jsa_tbt_attendees (
 id INTEGER PRIMARY KEY, session_id INTEGER NOT NULL REFERENCES jsa_tbt_sessions(id) ON DELETE CASCADE,
 participant_name TEXT NOT NULL, acknowledged INTEGER NOT NULL DEFAULT 1
);
`);
if(!db.prepare("PRAGMA table_info(jsas)").all().some(c=>c.name==='permit_id')) db.exec('ALTER TABLE jsas ADD COLUMN permit_id INTEGER REFERENCES permits(id)');
app.use(helmet({contentSecurityPolicy:false}));app.use(express.json({limit:'1mb'}));app.use(express.static(path.join(__dirname,'..','public')));
app.use('/api/auth/login',rateLimit({windowMs:60000,max:30}));
const roles=['Admin','HSE Manager','HSE Officer','Station In-charge','Supervisor','Worker / Contractor'];
const writeLog=(u,a,e,id)=>db.prepare('INSERT INTO activity_log(actor,action,entity,entity_id) VALUES(?,?,?,?)').run(u.name,a,e,String(id??''));
const one=(sql,...p)=>db.prepare(sql).get(...p),all=(sql,...p)=>db.prepare(sql).all(...p);
const stationScope=(req,rows)=>['Station In-charge','Supervisor','Worker / Contractor'].includes(req.user.role)?rows.filter(x=>(x.station_code||'')===req.user.station_code):rows;
const canWrite=['Admin','HSE Manager','HSE Officer','Station In-charge','Supervisor'];
app.post('/api/auth/login',(req,res)=>{const {email,password}=req.body||{};const u=one('SELECT * FROM users WHERE email=? AND password=? AND active=1',email,password);if(!u)return res.status(401).json({error:'Invalid credentials or inactive account'});const user={id:u.id,user_code:u.user_code,name:u.name,email:u.email,role:u.role,station_code:u.station_code,department:u.department};const token=issue(user);res.json({token,user});});
app.get('/api/auth/me',auth,(req,res)=>res.json(req.user));app.post('/api/auth/logout',auth,(req,res)=>{revoke((req.headers.authorization||'').replace(/^Bearer\s+/i,''));res.json({success:true});});
app.get('/api/bootstrap',auth,(req,res)=>res.json({user:req.user,stations:all('SELECT * FROM stations'),roles,permitTypes:JSON.parse(one("SELECT value FROM masters WHERE key='permit_types'").value)}));
app.get('/api/dashboard',auth,(req,res)=>{
 const p=stationScope(req,all('SELECT * FROM permits')),n=stationScope(req,all('SELECT * FROM near_miss')),a=stationScope(req,all('SELECT * FROM audits'));
 const month=new Date().toISOString().slice(0,7),near=n.filter(x=>(x.reported_on||'').startsWith(month)).length;
 const open=p.filter(x=>['Active','Pending Approval','Draft','HSE Review','Awaiting Approval','Issued','In Progress','Work Completed'].includes(x.status)).length,overdue=a.reduce((s,x)=>s+Number(x.overdue||0),0);
 let stations=all("SELECT * FROM stations WHERE category IN ('Terminal','Pumping','Delivery')");if(['Station In-charge','Supervisor','Worker / Contractor'].includes(req.user.role))stations=stations.filter(s=>s.code===req.user.station_code);const snap=stations.map(s=>({code:s.code,name:s.name,ptw:p.filter(x=>x.station_code===s.code&&['Active','Pending Approval','Draft','HSE Review','Awaiting Approval','Issued','In Progress','Work Completed'].includes(x.status)).length,manpower:all('SELECT COALESCE(SUM(manpower),0) n FROM daily_hse WHERE station_code=?',[s.code])[0].n}));
 const months=Array.from({length:6},(_,i)=>{let d=new Date();d.setDate(1);d.setMonth(d.getMonth()-5+i);return d.toISOString().slice(0,7)});
 const incident=months.map(m=>({month:m,near:n.filter(x=>(x.reported_on||'').startsWith(m)).length}));
 const permitStatus=['Active','Pending Approval','Closed','Rejected'].map(s=>({status:s,count:p.filter(x=>x.status===s).length}));
 res.json({manDays:1247,openPermits:open,nearMissMonth:near,overdue,stationSnapshot:snap,incident,permitStatus,recentAlerts:stationScope(req,all('SELECT * FROM alerts ORDER BY id DESC LIMIT 6'))});
});
// Electronic Permit-to-Work workflow APIs.
const ptwReadRoles=roles;
const ptwHse=['Admin','HSE Manager','HSE Officer'];
const ptwApprovers=()=>{const r=one("SELECT value FROM masters WHERE key='ptw_approval_roles'");return r?JSON.parse(r.value):['Admin','HSE Manager','Station In-charge']};
const ptwScoped=(req,row)=>!['Station In-charge','Supervisor','Worker / Contractor'].includes(req.user.role)||row.station_code===req.user.station_code;
app.get('/api/ptw/meta',auth,(req,res)=>{
 const raw=one("SELECT value FROM masters WHERE key='hazards'");
 const hazards=raw?JSON.parse(raw.value):[];
 const contractorsRaw=one("SELECT value FROM masters WHERE key='contractors'");
 const equipmentRaw=one("SELECT value FROM masters WHERE key='equipment'");
 const approval=one("SELECT value FROM masters WHERE key='ptw_approval_roles'");const scopedStations=stationsForUser(req).map(x=>x.code);const jsas=all('SELECT id,jsa_no,job_title,station_code,status FROM jsas ORDER BY id DESC').filter(x=>scopedStations.includes(x.station_code));const hira=all('SELECT id,activity,hazard,station_code,risk_score,residual_risk FROM hira ORDER BY id DESC').filter(x=>scopedStations.includes(x.station_code));res.json({hazards,contractors:contractorsRaw?JSON.parse(contractorsRaw.value):[],equipment:equipmentRaw?JSON.parse(equipmentRaw.value):[],approvalRoles:approval?JSON.parse(approval.value):['Admin','HSE Manager','Station In-charge'],stations:stationsForUser(req),jsas,hira});
});

function stationsForUser(req){return ['Station In-charge','Supervisor','Worker / Contractor'].includes(req.user.role)?all('SELECT * FROM stations WHERE code=?',req.user.station_code):all('SELECT * FROM stations');}
app.get('/api/jsa-workspace',auth,(req,res)=>{
 const permitted=all("SELECT p.*,a.job_location,a.work_scope FROM permits p LEFT JOIN ptw_assessments a ON a.permit_id=p.id ORDER BY p.id DESC").filter(p=>ptwScoped(req,p));
 const ids=permitted.map(p=>p.id);const jsas=ids.length?all(`SELECT j.*,p.permit_no,(SELECT COUNT(*) FROM jsa_work_steps s WHERE s.jsa_id=j.id) step_count,(SELECT MAX(initial_score) FROM jsa_work_steps s WHERE s.jsa_id=j.id) max_risk,(SELECT CASE WHEN COUNT(*)>0 THEN 'Completed' ELSE 'Pending' END FROM jsa_tbt_sessions t WHERE t.jsa_id=j.id) tbt_status FROM jsas j JOIN permits p ON p.id=j.permit_id WHERE j.permit_id IN (${ids.map(()=>'?').join(',')}) ORDER BY j.id DESC`,...ids):[];
 const hz=one("SELECT value FROM masters WHERE key='hazards'");
 res.json({permits:permitted,jsas,hazards:hz?JSON.parse(hz.value):[]});
});
app.post('/api/jsa-workspace',auth,(req,res)=>{
 if(!['Admin','HSE Manager','HSE Officer','Station In-charge','Supervisor'].includes(req.user.role))return res.status(403).json({error:'JSA creation not permitted'});
 const b=req.body||{},p=one('SELECT * FROM permits WHERE id=?',b.permit_id);
 if(!p||!ptwScoped(req,p))return res.status(404).json({error:'Permit not found or outside your station'});
 if(!['Draft','Rejected','HSE Review'].includes(p.status))return res.status(409).json({error:'JSA cannot be changed after approval workflow has advanced'});
 if(!b.job_title||!Array.isArray(b.steps)||!b.steps.length)return res.status(400).json({error:'JSA title and at least one job step are required'});
 for(const s of b.steps){if(!s.step_title||!s.hazard||!s.control||![s.likelihood,s.severity,s.residual_likelihood,s.residual_severity].every(v=>Number.isInteger(Number(v))&&Number(v)>=1&&Number(v)<=5))return res.status(400).json({error:'Each job step requires hazard, control and likelihood/severity from 1 to 5'});}
 const tx=db.transaction(()=>{
  const n=one("SELECT COALESCE(MAX(id),0)+1 n FROM jsas").n, no=`JSA-${new Date().getFullYear()}-${String(n).padStart(3,'0')}`;
  const jr=db.prepare("INSERT INTO jsas(jsa_no,job_title,station_code,prepared_by,date,hazards,controls,tbt_conducted,status,permit_id) VALUES(?,?,?,?,?,?,?,?,?,?)").run(no,b.job_title,p.station_code,req.user.name,new Date().toISOString().slice(0,10),b.steps.map(s=>s.hazard).join('; '),b.steps.map(s=>s.control).join('; '),0,'Under Preparation',p.id);
  const ins=db.prepare("INSERT INTO jsa_work_steps(jsa_id,step_order,step_title,hazard,consequence,likelihood,severity,initial_score,control_measure,residual_likelihood,residual_severity,residual_score) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)");
  b.steps.forEach((s,i)=>ins.run(jr.lastInsertRowid,i+1,s.step_title,s.hazard,s.consequence||'',Number(s.likelihood),Number(s.severity),Number(s.likelihood)*Number(s.severity),s.control,Number(s.residual_likelihood),Number(s.residual_severity),Number(s.residual_likelihood)*Number(s.residual_severity)));
  db.prepare("INSERT INTO ptw_events(permit_id,event_type,notes,actor_id,actor_name,actor_role) VALUES(?,?,?,?,?,?)").run(p.id,'JSA_CREATED',`${no} created with ${b.steps.length} job steps`,req.user.id,req.user.name,req.user.role);
  writeLog(req.user,'CREATE JSA','jsas',jr.lastInsertRowid);return jr.lastInsertRowid;
 });
 res.status(201).json({success:true,id:tx()});
});
app.get('/api/jsa-workspace/:id',auth,(req,res)=>{
 const j=one("SELECT j.*,p.permit_no,p.station_code FROM jsas j JOIN permits p ON p.id=j.permit_id WHERE j.id=?",req.params.id);
 if(!j||!ptwScoped(req,j))return res.status(404).json({error:'JSA not found'});
 const steps=all('SELECT * FROM jsa_work_steps WHERE jsa_id=? ORDER BY step_order',j.id);const sessions=all('SELECT * FROM jsa_tbt_sessions WHERE jsa_id=? ORDER BY id DESC',j.id).map(t=>({...t,participants:all('SELECT participant_name,acknowledged FROM jsa_tbt_attendees WHERE session_id=?',t.id)}));
 res.json({jsa:j,steps,sessions});
});
app.post('/api/jsa-workspace/:id/tbt',auth,(req,res)=>{
 const j=one("SELECT j.*,p.id permit_id,p.station_code,p.status permit_status FROM jsas j JOIN permits p ON p.id=j.permit_id WHERE j.id=?",req.params.id);
 if(!j||!ptwScoped(req,j))return res.status(404).json({error:'JSA not found'});
 if(!['Admin','HSE Manager','HSE Officer','Station In-charge','Supervisor'].includes(req.user.role))return res.status(403).json({error:'TBT recording not permitted'});
 const b=req.body||{},people=Array.isArray(b.participants)?b.participants.map(x=>String(x).trim()).filter(Boolean):[];
 if(!b.topic||!b.conducted_by||!b.confirmed||!people.length)return res.status(400).json({error:'TBT topic, conductor, confirmation and participant list are mandatory'});
 const tx=db.transaction(()=>{const r=db.prepare('INSERT INTO jsa_tbt_sessions(jsa_id,topic,conducted_by,confirmed) VALUES(?,?,?,1)').run(j.id,b.topic,b.conducted_by);const ins=db.prepare('INSERT INTO jsa_tbt_attendees(session_id,participant_name) VALUES(?,?)');people.forEach(x=>ins.run(r.lastInsertRowid,x));db.prepare("UPDATE jsas SET tbt_conducted=1 WHERE id=?").run(j.id);db.prepare("INSERT INTO ptw_events(permit_id,event_type,notes,actor_id,actor_name,actor_role) VALUES(?,?,?,?,?,?)").run(j.permit_id,'TBT_COMPLETED',`TBT recorded for ${j.jsa_no}; ${people.length} participants`,req.user.id,req.user.name,req.user.role);writeLog(req.user,'RECORD TBT','jsas',j.id);});
 tx();res.status(201).json({success:true});
});

app.get('/api/ptw',auth,(req,res)=>{
 let rows=all(`SELECT p.*,a.job_location,a.contractor,a.equipment_tag,a.work_scope,a.hazards_json,a.jsa_id,a.hira_id,a.gas_test_required,a.gas_test_reading,a.gas_test_unit,a.gas_test_by,a.ppe_json,a.loto_required,a.loto_details,a.barricading,a.emergency_ready,a.hse_observation,a.review_by,a.approval_by,a.started_at,a.completed_by,a.completed_at,a.closed_by,a.closed_at FROM permits p LEFT JOIN ptw_assessments a ON a.permit_id=p.id ORDER BY p.id DESC`);
 rows=rows.filter(r=>ptwScoped(req,r));res.json(rows);
});
app.post('/api/ptw',auth,(req,res)=>{
 if(!['Admin','HSE Manager','HSE Officer','Station In-charge','Supervisor'].includes(req.user.role))return res.status(403).json({error:'Permit registration not permitted'});
 const b=req.body||{};if(!b.type||!b.station_code||!b.description||!b.job_location||!b.work_scope||!b.valid_from||!b.valid_till)return res.status(400).json({error:'Complete the work identification and permit validity fields'});
 if(!ptwScoped(req,{station_code:b.station_code}))return res.status(403).json({error:'You can only register work for your assigned station'});
 if(new Date(b.valid_till)<new Date(b.valid_from))return res.status(400).json({error:'Permit end must be after permit start'});
 const hazards=Array.isArray(b.hazards)?b.hazards:[];if(!Array.isArray(b.ppe)||!b.ppe.length)return res.status(400).json({error:'Select required PPE'});
 const tx=db.transaction(()=>{
  const no=`WP-KGPL-${new Date().getFullYear()}-${String(one('SELECT COALESCE(MAX(id),0)+1 n FROM permits').n).padStart(4,'0')}`;
  const r=db.prepare(`INSERT INTO permits(permit_no,type,station_code,requester_id,requester,description,valid_from,valid_till,jsa_ref,status) VALUES(?,?,?,?,?,?,?,?,?,'Draft')`).run(no,b.type,b.station_code,req.user.id,req.user.name,b.description,b.valid_from,b.valid_till,b.jsa_id?String(b.jsa_id):null);
  db.prepare(`INSERT INTO ptw_assessments(permit_id,job_location,contractor,equipment_tag,work_scope,hazards_json,jsa_id,hira_id,gas_test_required,gas_test_reading,gas_test_unit,gas_test_by,ppe_json,loto_required,loto_details,barricading,emergency_ready) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(r.lastInsertRowid,b.job_location,b.contractor||'',b.equipment_tag||'',b.work_scope,JSON.stringify(hazards),b.jsa_id||null,b.hira_id||null,b.gas_test_required?1:0,b.gas_test_reading??null,b.gas_test_unit||'%LEL',b.gas_test_by||'',JSON.stringify(Array.isArray(b.ppe)?b.ppe:[]),b.loto_required?1:0,b.loto_details||'',b.barricading?1:0,b.emergency_ready?1:0);
  const ins=db.prepare('INSERT INTO ptw_hazard_links(permit_id,hazard_name,control_measure) VALUES(?,?,?)');hazards.forEach(h=>ins.run(r.lastInsertRowid,h.name,h.control||''));
  db.prepare('INSERT INTO ptw_events(permit_id,event_type,notes,actor_id,actor_name,actor_role) VALUES(?,?,?,?,?,?)').run(r.lastInsertRowid,'REGISTERED','Permit registered as Draft',req.user.id,req.user.name,req.user.role);
  writeLog(req.user,'REGISTER PTW','permits',r.lastInsertRowid);return r.lastInsertRowid;
 });res.status(201).json({success:true,id:tx(),message:'Permit registered in Draft status'});
});
app.get('/api/ptw/:id/events',auth,(req,res)=>{const p=one('SELECT * FROM permits WHERE id=?',req.params.id);if(!p)return res.status(404).json({error:'Permit not found'});if(!ptwScoped(req,p))return res.status(403).json({error:'Outside assigned station'});res.json(all('SELECT * FROM ptw_events WHERE permit_id=? ORDER BY id',p.id));});
app.post('/api/ptw/:id/action',auth,(req,res)=>{
 const p=one('SELECT * FROM permits WHERE id=?',req.params.id),a=one('SELECT * FROM ptw_assessments WHERE permit_id=?',req.params.id);if(!p||!a)return res.status(404).json({error:'PTW record not found'});if(!ptwScoped(req,p))return res.status(403).json({error:'Outside assigned station'});
 const {action,notes='',progress,gas_test_reading,gas_test_unit}=req.body||{};let next=p.status,extra={};
 if(action==='submit_review'){if(!['Draft','Rejected'].includes(p.status))return res.status(409).json({error:'Only Draft or Rejected permits can be submitted'});const jsas=all('SELECT id FROM jsas WHERE permit_id=?',p.id);if(!jsas.length)return res.status(400).json({error:'Create at least one JSA against this permit before HSE review'});for(const j of jsas){if(!one('SELECT id FROM jsa_work_steps WHERE jsa_id=?',j.id))return res.status(400).json({error:'Every linked JSA must contain job steps and hazard assessments'});if(!one('SELECT id FROM jsa_tbt_sessions WHERE jsa_id=? AND confirmed=1',j.id))return res.status(400).json({error:'Complete TBT and record participants for every linked JSA'});}if(a.gas_test_required&&a.gas_test_reading===null)return res.status(400).json({error:'Required gas test reading is missing'});next='HSE Review';}
 else if(action==='hse_review'){if(!ptwHse.includes(req.user.role))return res.status(403).json({error:'HSE review is restricted to HSE roles'});if(p.status!=='HSE Review')return res.status(409).json({error:'Permit is not awaiting HSE review'});if(!notes.trim())return res.status(400).json({error:'HSE review observations / recommendation are required'});next='Awaiting Approval';extra.review_by=req.user.name;extra.review_at=new Date().toISOString();extra.hse_observation=notes;}
 else if(action==='approve_issue'){if(!ptwApprovers().includes(req.user.role))return res.status(403).json({error:'Only configured approver roles can issue permits'});if(p.status!=='Awaiting Approval')return res.status(409).json({error:'Permit must complete HSE review before approval'});if(a.gas_test_required&&a.gas_test_reading===null)return res.status(400).json({error:'Required gas test is not recorded'});if(a.loto_required&&!a.loto_details)return res.status(400).json({error:'LOTO / isolation details are required'});if(!a.barricading||!a.emergency_ready)return res.status(400).json({error:'Barricading and emergency readiness must be confirmed'});next='Issued';extra.approval_by=req.user.name;extra.approval_at=new Date().toISOString();}
 else if(action==='start_work'){if(!['Supervisor','Station In-charge','HSE Officer','HSE Manager','Admin'].includes(req.user.role))return res.status(403).json({error:'Work start action not permitted'});if(p.status!=='Issued')return res.status(409).json({error:'Work cannot start before permit issuance'});next='In Progress';extra.started_at=new Date().toISOString();}
 else if(action==='monitor'){if(p.status!=='In Progress')return res.status(409).json({error:'Only in-progress permits can be monitored'});if(!notes.trim()&&!Number.isFinite(Number(progress)))return res.status(400).json({error:'Add a monitoring note or progress value'});}
 else if(action==='complete'){if(!['Supervisor','Station In-charge','HSE Officer','HSE Manager','Admin'].includes(req.user.role))return res.status(403).json({error:'Completion action not permitted'});if(p.status!=='In Progress')return res.status(409).json({error:'Only in-progress permits can be completed'});if(!notes.trim())return res.status(400).json({error:'Site clearance and completion notes are required'});next='Work Completed';extra.completed_by=req.user.name;extra.completed_at=new Date().toISOString();}
 else if(action==='close'){if(!ptwApprovers().includes(req.user.role))return res.status(403).json({error:'Permit closure requires an authorised approver'});if(p.status!=='Work Completed')return res.status(409).json({error:'Permit must be marked Work Completed before closure'});if(!notes.trim())return res.status(400).json({error:'Final closure / isolation restoration confirmation is required'});next='Closed';extra.closed_by=req.user.name;extra.closed_at=new Date().toISOString();}
 else if(action==='reject'){if(!ptwHse.includes(req.user.role)&&!ptwApprovers().includes(req.user.role))return res.status(403).json({error:'Rejection action not permitted'});if(!['HSE Review','Awaiting Approval'].includes(p.status))return res.status(409).json({error:'Permit cannot be rejected at this stage'});if(!notes.trim())return res.status(400).json({error:'Rejection reason is required'});next='Rejected';}
 else return res.status(400).json({error:'Unknown workflow action'});
 const tx=db.transaction(()=>{if(next!==p.status)db.prepare('UPDATE permits SET status=?,action_by=?,action_note=? WHERE id=?').run(next,req.user.name,notes,req.params.id);if(Object.keys(extra).length)db.prepare(`UPDATE ptw_assessments SET ${Object.keys(extra).map(k=>k+'=?').join(',')},updated_at=CURRENT_TIMESTAMP WHERE permit_id=?`).run(...Object.values(extra),req.params.id);if(action==='monitor')db.prepare('INSERT INTO ptw_events(permit_id,event_type,notes,progress,gas_test_reading,gas_test_unit,actor_id,actor_name,actor_role) VALUES(?,?,?,?,?,?,?,?,?)').run(p.id,'MONITORING',notes,progress??null,gas_test_reading??null,gas_test_unit||'%LEL',req.user.id,req.user.name,req.user.role);else db.prepare('INSERT INTO ptw_events(permit_id,event_type,notes,actor_id,actor_name,actor_role) VALUES(?,?,?,?,?,?)').run(p.id,action.toUpperCase(),notes,req.user.id,req.user.name,req.user.role);writeLog(req.user,action.toUpperCase(),'permits',p.id);});tx();res.json({success:true,status:next});
});

const defs={
 permits:{table:'permits',order:'id DESC',scope:true,create:['type','station_code','description','valid_from','valid_till','jsa_ref'],update:['status','action_by','action_note'],roles:['Admin','HSE Manager','HSE Officer','Station In-charge','Supervisor']},
 jsas:{table:'jsas',order:'id DESC',scope:true,create:['job_title','station_code','prepared_by','date','hazards','controls','tbt_conducted'],update:['tbt_conducted','status'],roles:['Admin','HSE Manager','HSE Officer','Station In-charge','Supervisor']},
 mocs:{table:'mocs',order:'id DESC',scope:true,create:['title','type','station_code','initiator','risk_level','description'],update:['status'],roles:['Admin','HSE Manager','HSE Officer','Station In-charge','Supervisor']},
 hira:{table:'hira',order:'risk_score DESC',scope:true,create:['activity','hazard','station_code','risk_score','controls','residual_risk','review_date'],update:['activity','hazard','risk_score','controls','residual_risk','review_date','status'],roles:['Admin','HSE Manager','HSE Officer']},
 maintenance:{table:'maintenance',order:'due_date',scope:true,create:['equipment','equipment_tag','station_code','due_date','frequency','completion','status'],update:['due_date','completion','status'],roles:['Admin','HSE Manager','HSE Officer','Station In-charge','Supervisor']},
 licences:{table:'licences',order:'days_left',scope:true,create:['title','authority','station_code','valid_till','days_left','status','owner'],update:['valid_till','days_left','status','owner'],roles:['Admin','HSE Manager','HSE Officer']},
 audits:{table:'audits',order:'id DESC',scope:true,create:['audit_type','station_code','audit_date','findings','open_actions','overdue','status','owner'],update:['open_actions','overdue','status','owner'],roles:['Admin','HSE Manager','HSE Officer','Station In-charge']},
 nearmiss:{table:'near_miss',order:'id DESC',scope:true,create:['title','station_code','reported_by','reported_on','severity','description'],update:['status','root_cause','corrective_action'],roles:['Admin','HSE Manager','HSE Officer','Station In-charge','Supervisor','Worker / Contractor']},
 dailyhse:{table:'daily_hse',order:'report_date DESC',scope:true,create:['station_code','report_date','manpower','ptw_issued','observations','inspections','submitted_by','remarks'],update:['manpower','ptw_issued','observations','inspections','remarks'],roles:['Admin','HSE Manager','HSE Officer','Station In-charge']},
 trainings:{table:'trainings',order:'scheduled_date DESC',scope:true,create:['course','person','station_code','scheduled_date','status','trainer'],update:['status','trainer'],roles:['Admin','HSE Manager','HSE Officer','Station In-charge']},
 courses:{table:'courses',order:'id',scope:false,create:['title','category','duration','progress','mandatory','active'],update:['progress','active'],roles:['Admin','HSE Manager','HSE Officer']},
 documents:{table:'documents',order:'id DESC',scope:false,create:['title','type','version','updated_at','category'],update:['title','type','version','category'],roles:['Admin','HSE Manager','HSE Officer']},
 alerts:{table:'alerts',order:'id DESC',scope:true,create:['title','message','severity','audience','station_code','created_by'],update:['severity'],roles:['Admin','HSE Manager','HSE Officer']}
};
function safeRows(key,req){const d=defs[key];let rows=all(`SELECT * FROM ${d.table} ORDER BY ${d.order}`);if(d.scope)rows=stationScope(req,rows);return rows;}
for(const [key,d] of Object.entries(defs)){
 app.get('/api/'+key,auth,(req,res)=>{let rows=safeRows(key,req);const {status,station,from,to,q}=req.query;if(status)rows=rows.filter(x=>x.status===status);if(station)rows=rows.filter(x=>x.station_code===station);if(from)rows=rows.filter(x=>(x.date||x.reported_on||x.report_date||x.scheduled_date||x.audit_date||x.due_date||'')>=from);if(to)rows=rows.filter(x=>(x.date||x.reported_on||x.report_date||x.scheduled_date||x.audit_date||x.due_date||'')<=to);if(q)rows=rows.filter(x=>JSON.stringify(x).toLowerCase().includes(q.toLowerCase()));res.json(rows);});
 app.post('/api/'+key,auth,(req,res)=>{if(!d.roles.includes(req.user.role))return res.status(403).json({error:'Create not permitted'});const body=req.body||{};if(d.scope&&['Station In-charge','Supervisor','Worker / Contractor'].includes(req.user.role)&&body.station_code!==req.user.station_code)return res.status(403).json({error:'You can only create records for your assigned station'});const fields=d.create.filter(k=>body[k]!==undefined);if(!fields.length)return res.status(400).json({error:'No valid fields supplied'});let row={...body};if(key==='permits'){row.permit_no=`WP-KGPL-${new Date().getFullYear()}-${String(one('SELECT COUNT(*) n FROM permits').n+1).padStart(4,'0')}`;row.requester_id=req.user.id;row.requester=req.user.name;row.status='Pending Approval';}if(key==='jsas'){row.jsa_no=`JSA-${new Date().getFullYear()}-${String(one('SELECT COUNT(*) n FROM jsas').n+1).padStart(3,'0')}`;row.status='Under Review';}if(key==='mocs'){row.moc_no=`MOC-${new Date().getFullYear()}-${String(one('SELECT COUNT(*) n FROM mocs').n+1).padStart(3,'0')}`;row.status='HSE Review';}if(key==='nearmiss'){row.nm_no=`NM-${new Date().getFullYear()}-${String(one('SELECT COUNT(*) n FROM near_miss').n+1).padStart(3,'0')}`;row.reported_by=req.user.name;row.status='Investigation';}const cols=Object.keys(row).filter(k=>[...d.create,'permit_no','requester_id','requester','status','jsa_no','moc_no','nm_no'].includes(k));const result=db.prepare(`INSERT INTO ${d.table}(${cols.join(',')}) VALUES(${cols.map(()=>'?').join(',')})`).run(...cols.map(k=>row[k]));writeLog(req.user,'CREATE',key,result.lastInsertRowid);res.status(201).json({success:true,id:result.lastInsertRowid,record:one(`SELECT * FROM ${d.table} WHERE id=?`,result.lastInsertRowid)});});
 app.patch('/api/'+key+'/:id',auth,(req,res)=>{if(!d.roles.includes(req.user.role))return res.status(403).json({error:'Update not permitted'});const record=one(`SELECT * FROM ${d.table} WHERE id=?`,req.params.id);if(!record)return res.status(404).json({error:'Record not found'});if(d.scope&&['Station In-charge','Supervisor','Worker / Contractor'].includes(req.user.role)&&record.station_code!==req.user.station_code)return res.status(403).json({error:'Outside assigned station'});if(key==='permits'&&req.body.status&&one('SELECT id FROM ptw_assessments WHERE permit_id=?',req.params.id))return res.status(409).json({error:'PTW workflow status must be changed through the Electronic PTW actions'});if(key==='permits'&&req.user.role==='Supervisor'&&req.body.status)return res.status(403).json({error:'Supervisor cannot approve or close permits'});if(key==='mocs'&&req.body.status==='Approved'&&!['Admin','HSE Manager'].includes(req.user.role))return res.status(403).json({error:'Only Admin or HSE Manager can approve MOC'});const fields=d.update.filter(k=>req.body[k]!==undefined);if(!fields.length)return res.status(400).json({error:'No editable fields supplied'});db.prepare(`UPDATE ${d.table} SET ${fields.map(k=>k+'=?').join(',')} WHERE id=?`).run(...fields.map(k=>req.body[k]),req.params.id);writeLog(req.user,'UPDATE',key,req.params.id);res.json({success:true,record:one(`SELECT * FROM ${d.table} WHERE id=?`,req.params.id)});});
}
app.get('/api/masters',auth,allow('Admin'),(req,res)=>{const stations=all('SELECT * FROM stations');const users=all('SELECT id,user_code,name,email,role,station_code,department,contractor,active FROM users');const masters={stations,users,roles:roles.map(name=>({name})),risk_matrix:JSON.parse(one("SELECT value FROM masters WHERE key='risk_matrix'").value)};all('SELECT key,value FROM masters').forEach(x=>{if(!['risk_matrix','roles'].includes(x.key))masters[x.key]=JSON.parse(x.value)});res.json(masters);});
app.put('/api/masters/:key',auth,allow('Admin'),(req,res)=>{const {key}=req.params,v=req.body;if(key==='stations'){const tx=db.transaction(rows=>{db.prepare('DELETE FROM stations').run();rows.forEach(x=>db.prepare('INSERT INTO stations(code,name,state,category,status) VALUES(@code,@name,@state,@category,@status)').run(x));});tx(v);return res.json({success:true});}if(key==='users'){const tx=db.transaction(rows=>{rows.forEach(x=>{if(x.id)db.prepare('UPDATE users SET name=@name,email=@email,role=@role,station_code=@station_code,department=@department,active=@active WHERE id=@id').run(x);else db.prepare('INSERT INTO users(user_code,name,email,password,role,station_code,department,active) VALUES(@user_code,@name,@email,@password,@role,@station_code,@department,@active)').run({...x,password:x.password||'ihb123'});});});tx(v);return res.json({success:true});}db.prepare('INSERT OR REPLACE INTO masters(key,value) VALUES(?,?)').run(key,JSON.stringify(v));res.json({success:true});});
app.post('/api/alerts',auth,allow('Admin','HSE Manager','HSE Officer'),(req,res)=>{const r=db.prepare('INSERT INTO alerts(title,message,severity,audience,station_code,created_by) VALUES(?,?,?,?,?,?)').run(req.body.title,req.body.message,req.body.severity,req.body.audience,req.body.station_code||'',req.user.name);res.status(201).json({success:true,id:r.lastInsertRowid});});
app.post('/api/quiz/attempt',auth,(req,res)=>{const {score,total}=req.body;const r=db.prepare('INSERT INTO quiz_attempts(user_id,user_name,score,total) VALUES(?,?,?,?)').run(req.user.id,req.user.name,score,total);res.json({success:true,id:r.lastInsertRowid});});
app.get('/api/quiz/attempts',auth,(req,res)=>res.json(req.user.role==='Admin'?all('SELECT * FROM quiz_attempts ORDER BY id DESC'):all('SELECT * FROM quiz_attempts WHERE user_id=? ORDER BY id DESC',req.user.id)));
app.get('/api/reports/:kind',auth,(req,res)=>{const key=req.params.kind;if(!defs[key])return res.status(404).json({error:'Unknown report'});const rows=safeRows(key,req);res.json({generated_at:new Date().toISOString(),count:rows.length,rows});});

app.get('/api/demo-users',(req,res)=>res.json(all('SELECT name,email,role,station_code FROM users WHERE active=1').map(u=>({...u,station:one('SELECT name FROM stations WHERE code=?',u.station_code)?.name||u.station_code}))));
function samplePdf(lines){
 const esc=s=>String(s).replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
 const content=['BT','/F1 11 Tf','50 790 Td','15 TL',...lines.flatMap((x,i)=>[...(i?['T*']:[]),`(${esc(x)}) Tj`]),'ET'].join('\n');
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`];
 let pdf='%PDF-1.4\n',offs=[0];objs.forEach((o,i)=>{offs.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${o}\nendobj\n`});const x=Buffer.byteLength(pdf);pdf+=`xref\n0 6\n0000000000 65535 f \n${offs.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n ').join('\n')}\ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;return Buffer.from(pdf);
}
app.get('/api/documents/:id/download',auth,(req,res)=>{const doc=one('SELECT * FROM documents WHERE id=?',req.params.id);if(!doc)return res.status(404).json({error:'Document not found'});const pdf=samplePdf(['IHB LIMITED','ONLINE SAFETY MANAGEMENT SYSTEM','','SAMPLE CONTROLLED DOCUMENT - DEMO / UAT ONLY','',`Title: ${doc.title}`,`Type: ${doc.type}`,`Version: ${doc.version}`,`Updated: ${doc.updated_at}`,'','Purpose and scope','Illustrative document for portal demonstration and UAT only.','Not an approved IHB procedure. Do not use to authorise field work.','','Document control','Owner: HSE Department','Status: Sample / For client review','','Contents','1. Purpose and scope','2. Roles and responsibilities','3. Safety requirements','4. Records and evidence','5. Review and approval','','END OF SAMPLE']);res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="IHB_${doc.id}_SAMPLE.pdf"`);res.send(pdf)});
app.get('/api/health',(req,res)=>res.json({status:'ok'}));
app.use((err,req,res,next)=>{console.error('[SMS API ERROR]',req.method,req.originalUrl,err&&err.stack||err);if(res.headersSent)return next(err);res.status(500).json({error:'Internal server error. Check the terminal for the detailed cause.'});});
app.listen(PORT,()=>console.log(`IHB SMS Portal ready: http://localhost:${PORT}`));

