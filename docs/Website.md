# Flow BotOps | Website handover

Muhammad Saad Malik · 23 December 2026

## What the customer sees

The company manages demo links and enquiries on its own website. Link to /help/ for the public guide, / for sign-in and /signup for viewer registration. Include the help folder and the legacy /product/ redirect from frontend/dist when publishing a new build. Signed-in viewers can open Help in the sidebar and follow four steps to the recorded run details. No staff credentials are needed. The sign-up form creates a viewer and starts a session without staff approval. The viewer can inspect a recorded portal check, review its approval and timing, compare a cancelled job, and filter run history. Account settings support optional two-step verification. Test data is labelled in the UI.

The example comes from an actual isolated browser test using generated credentials. The timeline represents the test's database events. No visitor launches a browser on the server. This is a sales preview of a local automation product. Do not advertise this package as a live multi-customer execution service. The full staff console stays in the private project.

## Viewer restrictions

The website accepts only showcase viewers. Its operations API returns a recorded sample on overview and denies other operations. The public shared login has its own viewer record and password. The live operator stays private. Deploy a new build of the website package with its own keys and accounts. The application limits each IP to 15 sign-in submissions per minute and five registrations in 15 minutes. The gateway can apply tighter limits.

## Render demo

Use the contents of the website ZIP in a private repository. Place render.yaml directly at its root. No workstation .env, private worker or local presenter files belong there. Select New Blueprint on Render, connect that repository and review the free Node web service and private Key Value service in Frankfurt. Check that both are available on the intended workspace. Do not approve a paid upgrade unintentionally.

Enter FLOW_MONGO_URI and FLOW_DEMO_PASSWORD in the hosting dashboard. Use a dedicated MongoDB Atlas user scoped to flow_showcase and permit the service's outbound IP ranges in Atlas. Use a fresh password for the client viewer, distinct from any workstation password. The shared email defaults to the existing local demo email. Set FLOW_DEMO_EMAIL before first launch to use a different company-approved email. The shared viewer is created on first startup. Subsequent starts preserve its hash. Remove FLOW_DEMO_PASSWORD after successful provisioning. Keep the automatically generated secrets stable.

Render provides the origin and port. Use the assigned HTTPS URL. Confirm /health/ready, shared sign-in, personal signup, sample results and logout. Verify that the live operator and all private actions are unavailable. A free Key Value restart can end viewer sessions. There is no worker, live browser execution or operator password in the public package.

## Dedicated staging host

Use a separate Linux host with Node 22, npm, MongoDB, Redis and nginx. A static file host cannot run this API. The service assumes a local gateway, Node on 127.0.0.1 port 5000, MongoDB port 27017 and Redis port 6379. Permit public access only to the HTTPS gateway and HTTP redirect. Allow management access privately.

1. Use a company-controlled subdomain and a valid certificate. Keep the site on its own origin and use a link from the company website. The app blocks embedding in frames.
2. Create an unprivileged system account named flow-showcase. Extract the website ZIP under /opt/flow-showcase. The backend and frontend directories must be direct children. Use a dedicated MongoDB principal authenticated in admin with readWrite only on flow_showcase. Use a separate password-protected Redis instance supporting DB 9. A Redis database number alone provides no access isolation. Keep both stores private. Do not use workstation keys, data or passwords.
3. From the backend directory, install the locked dependencies and run the one-time configuration wizard as the deployment owner. Replace the hostname with your own. It prompts privately for database details and creates fresh signing and MFA secrets. It refuses to overwrite an existing .env. Keep a restricted backup of that file and restrict read access to the service identity.

```sh
cd /opt/flow-showcase/backend
npm ci --omit=dev
node configureWebsite.js https://flow.example.invalid
```

4. Confirm the absolute Node path in security/flow-showcase.service. Give the service account read access to application files and exclusive read access to the root .env. Install the unit under /etc/systemd/system. The compiled frontend is included. To rebuild it from source, run npm run build from backend.
5. Replace all occurrences of flow.example.invalid and both certificate paths in security/gateway.conf. Include the file inside the nginx http block. The proxy must overwrite forwarded headers. Do not pass arbitrary client-provided values. Limit application port access to the trusted gateway.

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now flow-showcase
sudo nginx -t && sudo systemctl reload nginx
curl --fail https://flow.example.invalid/health/ready
```

6. Expect a ready response. Test signup with a temporary address, sign out, sign back in, open Inspect run and filter cancelled runs. Confirm private staff and vault endpoints are unavailable. Verify a different origin is rejected, cookies are Secure and HttpOnly, and the application is unreachable directly from outside. Test certificate renewal, service restart, backup restoration and rate limits before linking the public site. The local proxy simulation does not test these host controls.
7. To roll back, remove the company link, take the preview offline with sudo systemctl stop flow-showcase, restore a previously verified build and preserve the original secrets and database. Recheck readiness before restoring traffic.

## Before accepting public traffic

| Priority | Decision or check | Owner |
|---|---|---|
| Required | Choose hosting, DNS, certificate, support contact and approved privacy and retention policy | Company |
| Required | Confirm actual HTTPS, register/disable flow, central monitoring, resource limits and restore procedure on staging | Operations |
| Required | Review public registration abuse, email ownership, password recovery and MFA recovery. Email verification and self-service recovery are absent. No sensitive access may rely on these demo emails. | Product and security |
| Required | Perform independent security review and image and dependency checks. Resolve or document findings and retest. | Security |
| Before a live customer deployment | Separate signing and worker key custody, enforce required MFA, review each external portal and validate crash recovery. The existing browser fixture accepts synthetic nonempty fields. | Engineering |

## Evidence and reproducibility

In the private source tree, run node check.js --docker --capture from backend with the local test stack and execution enabled. The capture contains only version, action, timestamps and outcomes. Rebuild the website archive with security/packageWebsite.ps1. The archive excludes the private worker, vault, assignment PDF, local credentials, database files and staff operations routes. The sample is displayed through the authenticated API. Regenerate it only from successful authorized test runs.

The website test uses temporary accounts and simulated gateway headers. It checks host and origin rejection, viewer-only access, signup, login, cookies, token refresh and logout. The browser test checks signup, direct viewer access and recorded run details. Earlier assessment reports describe the local product and are not a public hosting assessment.
