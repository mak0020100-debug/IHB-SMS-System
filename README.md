# IHB Limited – Online Safety Management System (SMS) Portal

A runnable Node.js + SQLite prototype for the Kandla–Gorakhpur LPG Pipeline (KGPL) HSE workflow. The application includes authentication, role-based menus and API guards, station-level data scope, dashboard KPIs/charts, operational modules, master administration, report exports and PDF sample downloads.

## Requirements
- Node.js 18+ (20 LTS recommended)
- npm
- Internet connection for Chart.js CDN and Google Fonts (application data/API run locally)

## Run locally
Open the project folder in VS Code terminal / PowerShell:

```powershell
npm install
npm run init-db
npm start
```

Open http://localhost:3000

The SQLite database is created at `backend/db/sms.db`. To reset all demo data, stop the server, delete `backend/db/sms.db` and its `-shm` / `-wal` files if present, then run `npm run init-db` again.

## Demo credentials
All demo accounts use password `ihb123`.

| User | Role | Station | Email |
|---|---|---|---|
| Vikram Singh | Admin | Head Office | vikram.singh@ihb.co.in |
| Dr. Meena Sharma | HSE Manager | Head Office | meena.sharma@ihb.co.in |
| Rahul Sharma | HSE Officer | Kandla Terminal | rahul.sharma@ihb.co.in |
| Priya Desai | HSE Officer | Ratlam IP Station | priya.desai@ihb.co.in |
| Amit Patel | Station In-charge | Ratlam IP Station | amit.patel@ihb.co.in |
| Suresh Joshi | Supervisor | Viramgam Pumping Station | suresh.joshi@ihb.co.in |
| Raju Kumar | Worker / Contractor | Kandla Terminal | raju@contractor.in |

Additional seeded users are visible in the login screen.

## Role permissions
- **Admin:** all modules, master data and user administration.
- **HSE Manager:** all operational modules, reports, high-risk MOC approval; no master administration.
- **HSE Officer:** HSE operations, permit approval, incident investigation, training, alerts and reports.
- **Station In-charge:** assigned-station permits and operational records, local HSE and audit follow-up.
- **Supervisor:** assigned-station permit/JSA/MOC initiation, maintenance and near-miss reporting; cannot approve permits or MOC.
- **Worker / Contractor:** assigned-station read access, near-miss reporting, courses, quiz and documents.

Station In-charge, Supervisor and Worker / Contractor records are scoped to the user's assigned station. This is enforced in API reads and writes as well as the UI.

## Modules
- Dashboard: accident-free man-days, open permits, near-miss, overdue actions, six-month incident trend, permit distribution, station snapshot and alerts.
- Work permits: create, list, filter, approve, reject and close.
- JSA/TBT: create, list and update.
- MOC/interlock: create and HSE Manager/Admin approval.
- HIRA and maintenance registers.
- Statutory licences and audit compliance.
- Near-miss investigation and corrective action updates.
- Daily HSE reports.
- E-learning course progress, training records and quiz attempts.
- Controlled document library with generated sample PDF downloads.
- Broadcast alerts and MIS CSV reports.
- Admin masters: stations, users, roles and other reference lists; add/edit/toggle/delete operations.

## Prototype security and production hardening
This is a complete runnable **prototype**, not a certified production safety system. Demo passwords are plain text by design; sessions are in-memory and expire when the server restarts. Before production, replace demo auth with a vetted identity provider, hashed passwords, persistent sessions, CSRF protections, TLS, backups, monitoring, audit retention and formal security testing. HSE workflows, gas thresholds, statutory applicability, permit authority matrix, station hierarchy, man-day reset policy and all safety-critical controls require IHB approval. Sample PDFs are illustrative only and are not approved field procedures.

## Project structure
```text
ihb-sms-portal/
  package.json
  README.md
  backend/
    server.js
    middleware/auth.js
    db/init.js
  public/
    index.html
    css/styles.css
    js/app.js
```
