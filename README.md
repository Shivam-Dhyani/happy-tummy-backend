# Happy Tummy — Backend

Express REST API for an organizational tiffin-management application: employee access, daily menu publishing, tiffin ordering, daily counts and monthly expense reporting.

**[Open live application (production)](https://happy-tummy-app.netlify.app/)** · **[Try latest staging](https://dev-happy-tummy-app.netlify.app/)** · [Frontend repository](https://github.com/Shivam-Dhyani/happy-tummy-frontend)

Portfolio reviewers can use the frontend's fictional public demo without authentication or database access.

## Live services

| Environment | Frontend | Backend base | Health | Branch |
| --- | --- | --- | --- | --- |
| Production | [Live application](https://happy-tummy-app.netlify.app/) | [happy-tummy-backend.onrender.com](https://happy-tummy-backend.onrender.com/) | [/health](https://happy-tummy-backend.onrender.com/health) | [main](https://github.com/Shivam-Dhyani/happy-tummy-backend/tree/main) |
| Staging | [Development app](https://dev-happy-tummy-app.netlify.app/) | [dev-happy-tummy-backend.onrender.com](https://dev-happy-tummy-backend.onrender.com/) | [/health](https://dev-happy-tummy-backend.onrender.com/health) | [dev](https://github.com/Shivam-Dhyani/happy-tummy-backend/tree/dev) |

This README covers both branches. **The production deployment is currently the protected legacy single-company workspace.** The separate, isolated staging environment implements multiple companies, admin registration, email-based login, invitations, cookie sessions and optional Gmail sending. Production migration and promotion have not yet been approved. Free Render services can sleep; an initial readiness check may temporarily return 503 until MongoDB and the service are ready.

## Features and technology stack

- Managers manage employees, menus and organization-wide order history. Employees can place orders for themselves and see only personal records.
- Staging provides independent company accounts with a company administrator and employee membership. Scoped queries and authorization are enforced on the server.
- Menu CRUD currently comprises create/append and read; orders are create/read, not a full delete/update workflow. Monthly totals are calculated in the frontend, not payment transactions.

| Layer | Implementation |
| --- | --- |
| Runtime | Node.js, CommonJS, Express 4 |
| Database | MongoDB Atlas, Mongoose 8; indexes and transactions for account/tenant setup |
| Authentication | Node Crypto: salted scrypt password hashes, HMAC-SHA256 signed expiring sessions, version-based revocation |
| Access control | Express middleware, server-derived company role and tenant scope |
| Configuration | dotenv, Render environment variables |
| HTTP | JSON REST endpoints, CORS, bounded request size, Axios client on frontend |
| Email (optional, staging) | Gmail REST API through HTTPS, OAuth refresh flow; manual invite fallback |
| Testing and development | Node built-in test runner, Nodemon, npm lockfile |
| Deployment | Render web service, Netlify frontend proxy on dev, MongoDB Atlas |

## Architecture

```mermaid
flowchart TD
  B[React client] -->|Same-origin /api proxy on dev| N[Netlify]
  N --> E[Express]
  E --> H[Readiness and authentication middleware]
  H --> C[Employee / menu / order controllers]
  H --> A[Account and invitation services]
  C --> T[Company / employee scope]
  T --> M[(MongoDB Atlas)]
  A --> M
  A -. optional HTTPS .-> G[Gmail API]
```

The demo uses an independent, browser-only data adapter and does not reach the server. In real workspace mode the app verifies authentication before returning protected data.

### Security and tenancy (staging)

- `createCompany()` creates a company and its administrator in a MongoDB transaction; a globally unique normalized email maps to an account.
- `accountSession()` resolves account, company, role and employee identity from the database. `companyScope()` supplies the trusted company filter. Employee queries additionally constrain the authenticated employee ID.
- Browser clients get a first-party `__Host-ht_session` cookie (Secure, HttpOnly, SameSite=Strict, 7-day absolute expiration). Browser calls include `X-HT-Client: browser`; origins are allowlisted. Bearer support remains for legacy/non-browser clients.
- Passwords are salted and hashed using scrypt. Password and invitation resets rotate the account's authentication version; logout invalidates issued account sessions. The current process-local login/registration/invitation limiters help throttle abuse; they are not durable across instances/restarts.
- Admin-created invitations are random 256-bit tokens; only a SHA-256 hash and 24-hour expiry are stored. Activation atomically consumes the token, preventing replay. Legacy temporary passwords use a restricted 15-minute setup flow. Activation links are passed in a URL fragment, not in the server path.
- Protected responses are marked `no-store` on dev; public health reports readiness, not credentials or records. Avoid logging request secrets or tokens. Never commit or expose server environment values.
- Account setup is invitation based; self-service forgotten-password recovery and owner email verification are not implemented. Automated delivery is opt-in for explicitly allowed companies until durable abuse controls exist.

On `main`, login accepts a manager's configured shared password or employee name/password. A signed bearer token lasts four hours and employees are limited to their records. New tenant-specific data must not be mixed with legacy records. See [staging auth](https://github.com/Shivam-Dhyani/happy-tummy-backend/blob/dev/middleware/auth.js).

## Local development

Prerequisites: Node.js 22+ recommended (verified with Node 24), npm, and MongoDB Atlas or a local **replica set** (transactions used for multi-document registration). Use a separate database and test credentials; do not connect local development to production.

```bash
git clone https://github.com/Shivam-Dhyani/happy-tummy-backend.git
cd happy-tummy-backend
git checkout dev
npm ci
cp .env.example .env
```

Edit `.env` locally. Example values for staging code (placeholders, not real secrets):

```dotenv
PORT=5000
MONGO_URI=<your-local-replica-set-or-atlas-connection>
MONGO_DB_NAME=happy_tummy_local
WORKSPACE_SESSION_SECRET=<generate-a-new-random-secret>
ENABLE_COMPANY_REGISTRATION=true
PUBLIC_APP_URL=http://localhost:5173
CORS_ORIGINS=http://localhost:5173,http://localhost:4173
```

Generate a private signing secret with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

For the legacy `main` branch, provide a unique `WORKSPACE_MANAGER_PASSWORD` (12–128 characters) together with `WORKSPACE_SESSION_SECRET` and a separate Mongo URI. Do not enable legacy manager credentials in the multi-tenant staging environment.

```bash
npm run dev
# In a separate terminal:
curl -i http://localhost:5000/health
```

Expected once ready: HTTP 200 with `status: "ready"` and `database: "connected"`. A 503 means the database/index initialization or connection is not ready. Configure the [frontend local setup](https://github.com/Shivam-Dhyani/happy-tummy-frontend/tree/dev) to point to this server.

### Environment variable reference

| Variable | Purpose |
| --- | --- |
| `PORT` | Server port; defaults to 5000 |
| `MONGO_URI` | Private database connection string |
| `MONGO_DB_NAME` (dev) | Explicit database override to isolate environments |
| `WORKSPACE_SESSION_SECRET` | Private HMAC key, minimum 32 characters; distinct per environment |
| `WORKSPACE_MANAGER_PASSWORD` | Legacy workspace only; minimum 12 characters |
| `ENABLE_COMPANY_REGISTRATION` (dev) | Explicitly enables company registration when true |
| `CORS_ORIGINS` | Additional trusted origins (comma-separated); official origins are included |
| `PUBLIC_APP_URL` (dev) | Trusted frontend base for activation links |
| `EMAIL_PROVIDER` (dev) | Optional `gmail`; leave unset for manual links |
| `EMAIL_ENABLED_COMPANY_IDS` (dev) | Comma-separated allowlist of trusted companies for email |
| `GMAIL_FROM_EMAIL`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` (dev) | Dedicated sender and its app OAuth credentials; keep in Render secrets |

For real email delivery, authorize a dedicated sender for the Gmail `gmail.send` scope, configure the server-side OAuth credentials and company allowlist, and test delivery in staging. Gmail integration is implemented but **not enabled**. The Gmail connection to a separate assistant does not authorize this deployed service. The API sends a one-time link, never a password, and returns a delivery status with manual fallback. No paid email plan is required for the current manual flow. Do not add sender credentials to GitHub or client-side variables.

### Scripts

| Script | Purpose |
| --- | --- |
| `npm ci` | Reproducible install |
| `npm run dev` | Start with Nodemon for development |
| `npm start` | Run `node server.js` (Render start command) |
| `npm test` | Run Node's automated test suite without a production connection |

## REST API

Base path: `/api`. Health is intentionally public; all workspace endpoints require valid authentication. Staging browser clients use the first-party cookie; other clients may use a signed bearer token. The company scope is derived from the authenticated account, not an arbitrary supplied company ID.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/` | Public | Service status |
| GET | `/health` | Public | Database readiness and authentication configuration |
| POST | `/api/auth/login` | Public | Authenticate; dev uses email/password, main uses role/name/password |
| POST | `/api/auth/register` | Public when enabled (dev) | Create company and owner |
| POST | `/api/auth/accept-invitation` | Valid one-time invite (dev) | Set employee password and start session |
| GET | `/api/auth/session` | Authenticated (dev) | Restore verified role and company |
| POST | `/api/auth/change-password` | Authenticated (dev) | Change current or temporary password |
| POST | `/api/auth/logout` | Authenticated (dev) | Revoke session and clear cookie |
| GET | `/api/employees` | Admin / employee self | List team or self only |
| POST | `/api/employees` | Admin | Create employee; dev includes invitation |
| POST | `/api/employees/:id/invitation` | Admin (dev) | Issue/reset activation link and revoke old access |
| PUT | `/api/employees/:id/access` | Admin | Legacy manual password set/reset |
| GET | `/api/vegetables?date=<ISO date>` | Authenticated | Retrieve menu for a selected date |
| POST | `/api/vegetables/add` | Admin | Append/publish sabji items and prices |
| POST | `/api/tiffin/select` | Authenticated | Place order; employee can order only for self |
| GET | `/api/tiffin?start=<ISO>&end=<ISO>` | Authenticated | Query day/range of orders; employee sees own records |

### Request shapes (dev)

Examples describe the body schema; use only local or staging test accounts and real IDs returned from your test workspace. Passwords are user-selected (12–128 characters).

```text
POST /api/auth/register
  { companyName, name, email, password }
POST /api/auth/login
  { email, password }
POST /api/employees
  { name, email, department?, employeeCode? }
POST /api/auth/accept-invitation
  { token, password }
POST /api/auth/change-password
  { currentPassword?, newPassword }
POST /api/vegetables/add
  { date: ISO8601, vegetables: [{ name, price }] }
POST /api/tiffin/select
  { employeeId, tiffinType: "full" | "half" | "only-sabji", vegetableId, date: ISO8601 }
```

Menu dates are stored as ISO dates. Range queries use an inclusive start and exclusive end; omitting the end queries the next 24 hours. Invalid requests generally return 400; missing/expired credentials 401; insufficient role 403; unknown resource 404; conflict 409; rate limit 429; not-ready/unavailable service 503. The account session response includes role, name and company metadata, not credentials.

## Source layout and important functions

```text
server.js                       Express setup, middleware ordering and API routing
config/db.js                    MongoDB connectivity/readiness and dev index setup
middleware/auth.js              Credential checks, session and role guards
routes/
  employeeRoutes.js             Employee and access endpoints
  vegetableRoutes.js            Menu endpoints
  tiffinRoutes.js               Order endpoints
controllers/
  employeeController.js         Employee creation/listing and invitation issuance
  vegetableController.js        Date-specific menu creation and lookup
  tiffinController.js           Order validation, storage and reporting queries
models/
  Company.js                    Independent organization and admin (dev)
  Account.js                    Email credentials and membership (dev)
  Employee.js                   Team member profile
  Vegetable.js                  AvailableVegetables document and embedded menu items
  TiffinSelection.js            Employee meal selections
services/                       Staging business/domain services
  accounts.js                   Transactional company and employee registration
  tenant.js                     Authenticated company query scope
  invitations.js                Generate, hash and atomically consume invitations
  email.js                      Optional Gmail sender and delivery status
test/                           Node unit/regression tests
.env.example                    Environment variable template; no secrets
```

| Module | Important functions | Responsibilities |
| --- | --- | --- |
| `config/db.js` | `connectDB`, `isReady` | Connect, retry after failures; on dev ensure indexes exist before accepting requests |
| `middleware/auth.js` | `login`, `requireAuth`, `managerOnly`, `hashPassword`, `checkPassword`, `issueToken`, `setEmployeeAccess` | Authenticate, sign and validate sessions, authorize operations, support legacy access |
| `middleware/auth.js` (dev) | `register`, `accountSession`, `sendSession`, `readSession`, `changePassword`, `logout`, `passwordReady` | Create owners, resolve trusted identity, issue/restore cookie sessions, revoke credentials, enforce setup |
| `services/accounts.js` (dev) | `createCompany`, `createEmployee`, `normalizeEmail`, `validEmail`, `newVersion`, `inTransaction` | Validate account inputs, group inserts atomically and generate revocation versions |
| `services/tenant.js` (dev) | `companyScope` | Derive query filter only from server-authenticated identity |
| `services/invitations.js` (dev) | `createInvitation`, `validToken`, `filter`, `accept` | Generate and validate high-entropy tokens, enforce expiry and atomic consumption |
| `services/email.js` (dev) | `gmailConfigured`, `emailAllowed`, `inviteUrl`, `sendInvitation`, `invitationResult` | Build private activation link, authorize and rate-limit sending, return delivery state |
| `employeeController.js` | `addEmployee`, `getEmployees`, `inviteEmployee` (dev) | Create/list permitted users, manage invitation state and reset |
| `vegetableController.js` | `addVegetables`, `getVegetablesForDate` | Validate and persist date/menu inputs |
| `tiffinController.js` | `saveTiffinSelection`, `getTiffinSelections` | Validate meal/employee/menu association, retrieve authorized orders and enrich with menu details |

### Data model (staging)

- **Company**: organization name and sole primary admin account.
- **Account**: unique normalized email, role, company/employee references, credential hash, auth version, invitation expiry/hash. Sensitive fields excluded from normal projections.
- **Employee**: tenant reference, name, optional email, department and employee code.
- **AvailableVegetables** (`models/Vegetable.js`): one menu per company/date, embedded sabji name and price.
- **TiffinSelection**: company/employee references, meal type, menu/item reference and order date.

Compound indexes include company/date for menus (unique), and company/date and company/employee/date for orders. Legacy records may have no company ID and remain separate. Production requires an explicit backup and migration strategy, including its old menu-date uniqueness constraint; no automated migration or deletion is performed.

## Testing and deployment

Run `npm test` to verify account/role/tenant scoping, password hashing, signed session expiry, cookie attributes, temporary-password gates, revocation and invitation token replay protection on `dev`. Unit tests use controlled fixtures/mocks; they are not a full security or production integration audit. The staging live smoke checks exercised registration, refresh/session restoration, employee activation, replay rejection and logout using fictional QA accounts. Use the public health endpoint to verify readiness without creating or exposing real data.

Render tracks `main` for production and `dev` for staging. Build: `npm install`; start: `npm start`. The real configuration is managed in Render, MongoDB Atlas and Netlify; keep environments and credentials separate. Netlify's development build proxies API requests to staging Render via its same-origin `/api` rewrite. Backend processes can cold-start; retry health after initialization. Protect database connectivity and secrets; do not add a payment method or upgrade hosting without approval.

Release checklist: run tests, check account boundaries, confirm staging and production URLs, verify health, update both READMEs and changelog/status, obtain approval and perform a reviewed production data migration before merging staging into production. Documentation-only changes can skip a deploy.

## Outstanding work

- [ ] Configure and verify actual automated Gmail invitations using a dedicated authorized account (currently disabled).
- [ ] Add admin email verification, self-service password recovery and durable rate limiting/audit logging before broad public company onboarding.
- [ ] Review and migrate legacy production records/indexes; complete end-to-end tenant/security checks and obtain release approval.
- [ ] Add real database integration/CI tests, order idempotency and lifecycle/cutoffs, configurable prices and immutable billing snapshots if required for business rollout.

## Author

Built and maintained by [Shivam Dhyani](https://github.com/Shivam-Dhyani) · [Portfolio](https://shivam-dhyani.netlify.app/).

[Frontend documentation and demo](https://github.com/Shivam-Dhyani/happy-tummy-frontend)
