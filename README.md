# Flow BotOps

**[Open the live demo](https://flow-botops-demo.onrender.com/)** — Explore recorded automation runs in the read-only dashboard.

For the separate read-only company website configuration, see [Website handover](docs/Website.md). Website visitors see actual recorded synthetic results through the dashboard. Staff operations stay private.
Muhammad Saad Malik · Cyber Security internship · Product 12/14

This local demonstration runs two reviewed automation definitions against a disposable synthetic portal. Do not enter real portal credentials. See [security design](docs/Security.md), [assessment](security/Assessment.md) and [traceability](docs/Checklist.md).

## Existing Windows workspace
Use PowerShell, Node 22, npm, Edge, Docker Desktop with Linux containers and the existing MongoDB and Redis volumes. Preserve the existing .env, admin MFA, RSA pair and approval keys. The public PEM is local. The worker PEM is in %USERPROFILE%\.flow-botops\worker-secrets. The first approval initializes separate Ed25519 keys outside the project. The integration test has already initialized these on the development machine.

For a fresh installation only, populate .env from .env.example with independently generated Mongo and Redis credentials, two separate random JWT secrets and a 32-byte hexadecimal MFA key. Set NODE_ENV=development and BOTOPS_DEMO=1 only on loopback. Use generateVaultKeys.js only on a new installation with neither RSA file present. This repository assumes the existing enrolled admin.

### Install or rebuild
```powershell
Set-Location D:\Flow-BotOps
docker compose up -d --no-recreate mongodb redis
docker build -t flow-local:1 .\worker
Set-Location backend
npm.cmd ci
npm.cmd run build
```

### Start
```powershell
Set-Location D:\Flow-BotOps
docker compose up -d --no-recreate mongodb redis
Set-Location backend
npm.cmd start
```
In a second terminal run the trusted launcher. Enter the existing vault passphrase locally. The API never prompts for it.
```powershell
Set-Location D:\Flow-BotOps\backend
npm.cmd run runner
```
The React UI and API share http://127.0.0.1:5000 and /api. Use a separate private browser window for review. If no reviewer exists, run the following once in a private terminal and choose a unique password.
```powershell
Set-Location D:\Flow-BotOps\backend
node enroll.js reviewer reviewer@example.test
```

### Sign in and sign up
On the configured Windows workstation, use Flow BotOps.cmd for both existing accounts. Live Login Details.cmd provides the operator password privately. See [local account guide](docs/Presenter.md).
Use http://127.0.0.1:5000/ for the demo workspace. The optional /?login=staff URL also displays a tenant field. Each account uses its own email and password. New users sign up at /signup with an 8–128 character password and immediately enter the read-only demo. Registration does not verify email ownership. Only use synthetic data in the demo workspace. Never share an administrator password.

### Client access and staff separation
The reserved local account created by demoAdmin.js signs in with its existing credentials. The server assigns a viewer session on login and refresh even when the stored record has a legacy admin role. This account can inspect only the synthetic overview. It cannot change shared verification settings, read staff records, manage credentials or execute jobs. Existing personal viewers retain their own verification settings. Use separate private staff identities for operational work. The public website keeps its own viewer accounts and database.

The API allows 15 login submissions per minute and five signup submissions in 15 minutes per source IP. Requests over the limit return 429 with Retry-After. The existing five-failure account lockout also applies.

### Private staff demonstration
1. Sign in at /?login=staff. Local demo MFA is optional. Personal users can choose Access → Set up authenticator, verify their password and scan a private QR code within five minutes. Disabling requires a password and fresh code. Either change ends existing sessions. The remaining steps assume MFA is enabled. Without it the local demo does not meet the PDF vault and execution step-up requirements.
2. Open Vault, store synthetic data and copy the returned record ID. View metadata with another code if needed. The ID is a reference, never a password.
3. In Automations create a named version using login or check-status. The only target runs on the worker loopback. The fixture accepts any nonempty synthetic fields and returns Ready.
4. Sign in as reviewer separately, inspect the action, author, version and destination, then approve with a fresh code. A rejection requires a new draft. Reuse a name for a revision. Rollback creates a new pending copy of an earlier approved action.
5. As admin, select Run or schedule. Paste the credential ID, enter zero for now or a delay of 1–1440 minutes and verify a fresh OTP. Operators need the reference from an admin. Check Runs and Audit. Updates arrive every 12 seconds.
6. Schedule another job and cancel it or use Emergency stop in an isolated demonstration. Stop affects every tenant. Resume requires a new code. Cancelled jobs stay cancelled. Review Alerts and Access, then sign out in both windows.
7. Rotate or delete the synthetic credential with fresh MFA. Keep the assigned admin intact.

### Tests
Run from backend with Docker services online. Use the local demo installation only. The API checks use generated users in random tenants. The stop test uses flow_security_tests. Test records are removed by tenant. Queue bookkeeping and expiring session keys can remain.
```powershell
node testRBAC.js
node testMFA.js
node testEncryption.js
node check.js --ui --docker
node checkStop.js
node checkDemoSafety.js
node clientDemo.js
node checkWebsite.js
node checkPreview.js
& ..\security\verify-container.ps1
npm.cmd audit
node reports.js
```

### Shutdown
Wait for active runs or cancel them. Press Ctrl+C in the runner and API terminals. To stop the data services while retaining volumes run
```powershell
Set-Location D:\Flow-BotOps
docker compose stop mongodb redis
```

### Data flow
```mermaid
flowchart LR
  UI[React on loopback] -->|cookies and fresh MFA| API[Express]
  API -->|encrypted record and signed version| DB[(MongoDB)]
  API -->|tenant and run ID| Q[(Redis and BullMQ)]
  Q --> R[Trusted runner]
  DB --> R
  K[Encrypted worker key and local prompt] --> R
  R -->|private stdin| W[Disposable Docker worker]
  W -->|loopback only| P[Synthetic portal inside worker]
  W -->|exit status| R
  R -->|fixed outcome and audit| DB
```
