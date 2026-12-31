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

## V16 development update — Electronic Permit-to-Work

This development build adds an additive SQLite migration for the electronic PTW workflow. Existing V15 tables and records are retained.

### PTW lifecycle

`Draft → HSE Review → Awaiting Approval → Issued → In Progress → Work Completed → Closed`

A permit may also be marked `Rejected` during review / approval. Work start is blocked unless the permit is `Issued`. PTW status changes are performed through the dedicated workflow action API; direct status edits for PTW-linked permits are rejected.

### Included in this build

- Work identification: permit type, station, work location, contractor, equipment, work description, scope and validity.
- Required linked JSA and HIRA records from the same station.
- Hazard selection from the central Hazard Master with permit-specific control measures.
- Safety assessment fields for gas test, PPE, LOTO / isolation, barricading and emergency readiness.
- HSE review observations, configured approval roles, issuance, work start, monitoring events, completion and closure notes.
- Permit event log and application activity log entries.
- Dashboard open-permit drill-down to Electronic PTW and a compact Back navigation control.
- Admin master-data entry for `ptw_approval_roles` (default: Admin, HSE Manager, Station In-charge).

### Important deployment note

This remains a development / UAT prototype. The default approval roles are configurable but must be confirmed against IHB's approved delegation-of-authority matrix. Gas acceptance limits, permit-specific mandatory controls, isolation verification and statutory requirements must be configured and validated by IHB HSE before operational use. Do not use this prototype as the sole authority to permit field work. Render Free does not provide durable local SQLite storage across service restarts; configure persistent storage / managed database before entering production records.

### Local run

```powershell
npm install
npm start
```

The V16 schema is applied additively at server startup to the configured SQLite database.


## V17 – Integrated PTW / JSA / HIRA workflow update

- Sidebar label changed to **Permit to Work**; duplicate legacy Work Permit Management navigation removed.
- Work Permit registration now creates the parent permit first and no longer requires selecting an existing JSA/HIRA at registration.
- JSA workspace shows registered permits and allows one or more JSA records to be created against a permit.
- JSA records support multiple job steps with hazard, consequence, likelihood, severity, control measures, and residual risk scoring.
- TBT recording captures topic, conductor, participants, and supervisor confirmation.
- HSE review submission is blocked until each linked JSA has job-step hazard assessments and a confirmed TBT record.
- Database migration adds `permit_id` to JSA records and creates JSA step and TBT attendance tables without dropping existing data.
- Risk bands used in the UI are illustrative and must be aligned with IHB's approved risk matrix before production use.
