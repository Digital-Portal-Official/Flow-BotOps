# One local sign-in page

Start Docker Desktop and open Flow BotOps.cmd. Both accounts use http://127.0.0.1:5000/ and the same email and password form. Sign out before changing accounts.

* The existing client login stays read-only. Its dashboard shows synthetic sample results.
* The operator signs in as presenter@example.test. Run Live Login Details.cmd under the original Windows profile to copy the protected password. Paste it before closing the dialog. Do not share this account.
* Sign up creates personal viewer accounts only.

For a live check, open Overview, select Run now and Confirm. The timeline updates until the local browser finishes. The portal, data and signed sample approval are synthetic. Runs shows the history.

The private installation uses the existing operator database and isolated queue through a private process. No second browser port or automatic login is required. The public website remains viewer-only. Keep the local operator tools and Windows credentials private.
