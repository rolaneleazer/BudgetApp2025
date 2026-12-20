# Budget App — Personal Finance & Semi-Monthly Suite

A full-stack personal finance operating system engineered for **Philippine semi-monthly (`5th` & `20th`) payroll workflows**, real-time account passbooks, two-way credit card budgeting, multi-user RBAC security, automated email reporting, and native **Model Context Protocol (MCP)** connectivity for AI assistants (ChatGPT, Gemini, Claude, and Cursor).

Built with **React 18**, **Vite**, **Tailwind CSS v4**, **Radix UI**, **Recharts**, **Express 5**, **Supabase** (Auth, PostgreSQL, Realtime), and **Vercel Serverless Functions**.

---

## Table of Contents

- [Core Highlights](#core-highlights)
- [System Architecture](#system-architecture)
- [Module-by-Module Guide](#module-by-module-guide)
  - [Main Workspace](#main-workspace)
  - [Manage Modules](#manage-modules)
  - [Analytics Modules](#analytics-modules)
  - [Admin, Security & Engineering System](#admin-security--engineering-system)
- [Workspace UX & Personalization](#workspace-ux--personalization)
- [Getting Started (Local Development)](#getting-started-local-development)
- [Environment Variables Reference](#environment-variables-reference)
- [Model Context Protocol (MCP) Server & AI Integrations](#model-context-protocol-mcp-server--ai-integrations)
- [API Endpoints & Automated Schedules](#api-endpoints--automated-schedules)
- [Available NPM Scripts](#available-npm-scripts)
- [Vercel Deployment & Security Hardening](#vercel-deployment--security-hardening)

---

## Core Highlights

- **PH Semi-Monthly Budgeting (`5th` & `20th` + `Full Month`)** — Purpose-built for twice-monthly paychecks with configurable **PH DOLE Overtime & Withholding Tax** formulas (`125%` Weekday, `130%` Rest Day/Weekend ≤8h, `169%` Excess >8h) and a live **Salary Monitor** tracking paid, pending, offset, and remaining take-home cash.
- **Remaining-Balance Bill Account Offsets & Additional Income** — Cover unpaid gaps on partially paid bills from a savings or e-wallet account (with `Remaining`, `Full Bill`, and `Half` presets, auto-enabled `Mark as Paid`, and optional atomic account deduction + Transactions sync), and log unexpected inflows like **Tax Refunds**, **Bonuses**, or **Reimbursements** directly into cutoff Take-Home.
- **Two-Way Credit Card Sync & Master Monthly Budget Template** — Link cards from Debts directly into `5th` or `20th` cutoffs pulling live **Statement Balance**, **Minimum Due**, **Active Installments**, or a **Manual Amount**, and reuse one editable **Master Template** across future months using **Merge** or **Replace**.
- **Interactive Drag-and-Drop Reordering** — Always-on drag handles on desktop (plus keyboard arrow support and touch-friendly Up/Down buttons on mobile) for both **Bank & E-Wallet Account cards** (synced globally across the app) and **Planned Bills & Expenses** rows, with instant auto-save.
- **Account Passbooks & Unified Transaction Ledger** — Real-time running balances per account, customizable bank brand logos/accent colors, Money In/Out logging, and a searchable unified ledger across manual entries, credit card charges, and installments.
- **Security, RBAC & Active Defense** — Multi-user role-based permissions, Vault PIN lock, one-click Privacy/Fake Mode masking, Canary Decoy Account trap, Vercel HSTS/CSP headers, and active honeypot probe routes.
- **Remote & Local MCP Server** — Exposes 9 structured financial & codebase tools over both **Stdio** (local AI IDEs/CLIs) and **Streamable HTTP + OAuth** on Vercel (ChatGPT & Gemini Spark).

---

## System Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                     Client SPA (React 18 + Vite + Tailwind v4)               │
│  ┌────────────────┐  ┌──────────────────┐  ┌───────────────┐  ┌───────────┐  │
│  │ Main & Manage  │  │ Monthly Budget   │  │ Analytics &   │  │ Admin &   │  │
│  │ Dashboards,    │  │ 5th/20th, DOLE   │  │ Investments,  │  │ Security, │  │
│  │ Passbooks, Tx  │  │ OT, Offsets, Tpl │  │ Pru, Graph    │  │ RBAC, Ops │  │
│  └───────┬────────┘  └────────┬─────────┘  └───────┬───────┘  └─────┬─────┘  │
└──────────┼────────────────────┼────────────────────┼────────────────┼────────┘
           │                    │                    │                │
           ▼                    ▼                    ▼                ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│           Backend Layer (Express 5 Dev/Prod Server & Vercel /api/*)          │
│                                                                              │
│  • /api/mcp & /api/oauth/*   ──► Remote MCP Server (ChatGPT / Gemini Spark)  │
│  • /api/admin & /api/profile ──► RBAC User Management & Diagnostics          │
│  • /api/schedules & /api/send-report ──► Daily Cron & SMTP Email Reports     │
│  • /api/honeypot             ──► Active Intrusion / Probe Telemetry Traps    │
└───────────────────────────────┬──────────────────────────────┬───────────────┘
                                │                              │
                                ▼                              ▼
┌─────────────────────────────────────────┐  ┌─────────────────────────────────┐
│     Supabase (Auth + PostgreSQL +       │  │   Local & Automated Tooling     │
│        Realtime + user_data JSON)       │  │                                 │
│  • Cloud sync across devices            │  │  • mcp/stdio.js (Local MCP)     │
│  • Multi-user roles & permissions       │  │  • agent/code-sentinel.js (SAST)│
│  • Realtime Postgres stream monitoring  │  │  • scripts/pre-deploy-check.js  │
└─────────────────────────────────────────┘  └─────────────────────────────────┘
```

---

## Module-by-Module Guide

The application is organized into four primary navigation groups matching the in-app sidebar and mobile navigation shell.

### Main Workspace

#### 1. Dashboard
- High-level financial executive summary displaying net worth, liquid balances, monthly income vs. expenses, and net savings rate.
- Multi-timeframe trend analytics (`3M`, `6M`, `12M`, `All`), **Accounts & Allocation** breakdown, **Recent Activity** feed, and **Quick Shortcuts & Snapshots**.

#### 2. Account Dashboard & Passbook
- **Bank & E-Wallet Accounts Grid**: Visual card layout for every bank, savings, digital wallet, and investment account showing available balance, portfolio share progress bar, and inline `In` / `Out` totals.
- **Drag-and-Drop Card Reordering**: Always-on grip handle on desktop (with keyboard arrow support) and touch-friendly Up/Down buttons on mobile; dropping a card auto-saves and syncs the custom order globally across Accounts and all account dropdowns.
- **Per-Account Passbook Drawer**: Clicking any card opens a searchable, flow-filtered (`All / In / Out`) passbook ledger with running balances and period filters (`All Time`, `This Month`, `30 Days`, `7 Days`, `Custom`).
- **Quick Money In / Money Out**: Instant credit/debit logging with automatic account balance reconciliation and optional budget exclusion.
- **Card Appearance Customizer**: Customize bank logos (preset or uploaded), accent colors, logo backgrounds, and subtitles per account.
- **Canary Decoy Card**: Optional security decoy account integrated with the Cyber Security module to detect unauthorized access.

---

### Manage Modules

#### 3. Monthly Budget *(Flagship Module)*
Built around Philippine semi-monthly (`5th Payday` and `20th Payday`) cutoffs plus a unified `Full Month` analytics tab:

- **Income & Overtime Calculator**:
  - Tracks semi-monthly `Base Salary`, `Weekday OT`, `Weekend / Rest Day (≤8h)`, and `Rest Day Excess OT (>8h)` with a separated Gross / Withholding Tax / Net breakdown table (and zero-scroll stacked cards on mobile).
  - **Configurable OT Rates & PH DOLE Auto-Calculator**: Responsive modal (sticky bottom sheet on mobile) that derives hourly rates automatically from monthly base salary and standard work hours (`174h` / `21.75 days` DOLE standard) at `125% / 130% / 169%` multipliers, with custom rate overrides and withholding tax presets (`0%`, `20%`, `25%`, `30%`).
- **Additional & Unexpected Income**:
  - Itemized per-cutoff inflows with quick presets (**Tax Refund**, **Bonus / 13th Month**, **Reimbursement**, **Side Income**, **Other**).
  - Adds directly into **Cutoff Take-Home**, **Cash on Hand Today**, **Remaining Salary**, and **Full Month** totals, with a live before/after impact preview.
  - Optional toggle per entry to credit a chosen Account balance and record a `Manual Credit` in Transactions (with automatic delta/reversal reconciliation on edit or delete).
- **Live Salary Monitor**:
  - Real-time paycheck runway displaying **Cutoff Take-Home** (`Base + OT + Extra`), **Paid from Salary**, **Pending (Salary)**, **Remaining Salary / Shortfall**, **Cash on Hand Today**, stacked **Salary Allocation** bar, and per-account offset summary.
- **Cutoff Financial Health Strip**:
  - Tracks **Safe-to-Spend**, **Debt-to-Income (DTI %)** (`Healthy / Watch / High`), **Carryover Drag**, **Queued Next Cutoff**, and **Category Spend Share** (`Fixed`, `Debt`, `Investment`, `Variable`).
- **Planned Bills & Expenses Table**:
  - **Always-On Row Reordering**: Drag-and-drop grip handle column on desktop (with directional 2px drop indicator) and Up/Down move buttons on mobile—auto-saved per cutoff and safe even when `Unpaid only` or `Offset only` filters are active.
  - **Remaining-Balance Bill Account Offsets**: Detects unpaid remaining balances on partially paid bills (e.g., `₱34,143` due with `₱18,000` paid from salary → defaults to offsetting the `₱16,143` gap), provides **Remaining**, **Full Bill**, and **Half** presets, updates `Actual` to the combined `Salary + Account` total to clear remaining warnings without charging Salary Monitor, includes an auto-enabled **Mark as Paid** switch, supports optional atomic account deduction + Transactions sync, and cleanly restores the original salary amount on **Clear Offset**.
  - **Carry Over & Pass / Move**: Roll unpaid debt/bill balances (or pass unused discretionary funds) forward to the next cutoff, next month, or any future cutoff with optional interest (`%` or flat `₱`) and new charges.
  - **Live Credit Card Billing Sync**: Inline one-tap `Sync latest` button on unpaid card-linked rows whenever the card's live balance/installment figure changes in Debts.
- **Master Monthly Budget Template**:
  - Single reusable template covering both `5th` and `20th` cutoffs: editable base salaries, fixed/recurring bills (`Auto-fill` vs. `Actual ₱0` defaults), one-tap **Capture from Current Month**, and **Live Linked Credit Cards** that dynamically pull the latest figures when applied.
  - Supports **Merge** (preserves existing & rolled bills, optionally refreshes unpaid linked cards) or **Replace** (clean rebuild with optional rollover preservation).
- **Full Month Overview**:
  - Month-over-Month (`MoM`) performance deltas, **Base Salary Coverage & OT Dependency**, **Monthly Debt & Rollover Summary**, Budget vs. Actual category bar chart, and side-by-side `5th` vs. `20th` summaries.

#### 4. Accounts
- Dedicated CRUD directory of all bank, checking, savings, e-wallet, and investment accounts with type filtering, allocation summary bars, and balance editing.

#### 5. Reconcile & Audit
- Cross-checks stored account balances against recorded ledger transactions to spot discrepancies and adjust balances cleanly with audit clarity.

#### 6. Transactions
- Unified, searchable, paginated transaction stream (default `20` per page) aggregating manual debits & credits (`debitHistory`), credit card charges (`ccHistory`), and installment entries (`installmentHistory`), with inflow/outflow metrics and source/account filters.

#### 7. Debts & Credit Cards
- Manages credit cards and loans with credit limit utilization bars, statement balances, minimum due amounts, payment logging, and an **Installment Plans** tracker (`paidMonths / totalMonths`, monthly amortization, completion status).
- **Monthly Budget Plan Integration**: Configure whether each card is included in Monthly Budget & Master Template, pick `5th` or `20th` cutoff, select the billing basis (**Statement Balance**, **Minimum Due**, **Active Installments**, or **Manual Amount**), and optionally sync immediately into the active month.

#### 8. Credits (Owed to You)
- Tracks money lent to friends, family, or colleagues across `Pending` and `Collected` tabs with partial/full payment recording and notes.

#### 9. Goals (Major Expenses)
- Tracks sinking funds and major financial targets across `Active` and `Completed` tabs with progress bars and contribution updates.

#### 10. Budget History
- Multi-month historical ledger summarizing income, overtime, extra income, expenses, savings, and savings rates across every recorded month.

#### 11. Bills Calendar
- Calendar view of recurring bill due dates and credit card statement cycles for upcoming cash-flow planning.

---

### Analytics Modules

#### 12. Investments
- Tracks investment holdings, cost basis, current market valuation, and portfolio allocation.

#### 13. Pru Life Funds
- Specialized Philippine **Pru Life UK** VUL / unit-linked fund tracker supporting live NAVPU lookups and unit valuations (powered by `mcp/pruFunds.js`).

#### 14. Financial Graph
- Interactive, zoomable, draggable force-directed network visualization mapping relationships between accounts, monthly expenses, debts, and cash-flow nodes.

#### 15. Reports
- Multi-range financial performance reports (`3M`, `6M`, `12M`, `All`) paired with on-demand and scheduled **SMTP Email Report** generation (`api/send-report.js`, `api/schedules.js`).

---

### Admin, Security & Engineering System

#### 16. Cyber Security & Privacy Protection
- **Vault PIN Lock**: Optional PIN lock screen to protect financial figures on shared devices.
- **Privacy / Fake Mode**: One-click global toggle in the top header that masks all Peso balances (`₱••••••`) while keeping layout and workflows usable in public spaces.
- **Active Honeypot Traps**: Rewrites probing routes (`/.env`, `/.env.local`, `/api/debug-env`, `/api/v1/export-db`, `/admin-backup.sql`) to `/api/honeypot.js` to log and flag reconnaissance attempts.
- **Canary Decoy Account**: Decoy account card trap on Account Dashboard for unauthorized browsing detection.

#### 17. Admin Console & RBAC *(Admin Only)*
- **User Directory**: View, manage roles, activate/deactivate users, and inspect accounts in safe **View-As-User** read-only mode.
- **Role Permissions Matrix**: Granular module-level permissions (`none`, `read`, `write`, `update`) enforced across navigation and handlers.
- **System Diagnostics & Execution History**: Live health checks, admin test suite runner (`/api/admin-tests.js`), and execution logs.
- **PostgreSQL Realtime Stream**: Live monitor of Supabase database change events.

#### 18. Built-in Engineering & Operations Modules
- **Environment Hub** *(Admin)* — Audits configured client/server environment variables and external integration readiness (`mcp/envAuditApi.js`).
- **Code Sentinel** — Real-time static security/quality scanner (`SAST` & `SCA`) with auto-remediation workflows (`agent/code-sentinel.js`, `agent/scanners.js`, `agent/remediation.js`).
- **Pullboard (Specs)** — Spec-driven verification workflow tied to `SPEC.md` and `scripts/pre-deploy-check.js`.
- **Additional System Dashboards** — Includes `UX/UI Agent`, `CPU & RAM Monitor`, `AI Second Brain`, and `AI Office HQ` operational modules gated by RBAC permissions.

---

## Workspace UX & Personalization

- **Customizable Navigation**: Pin favorite modules to the desktop sidebar and mobile bottom bar, reorder links, rename labels, and organize groups (`NavCustomizerModal`) — persisted to both cloud and `localStorage`.
- **Dual Light & Dark Themes**: Complete semantic CSS variable pairing across cards, tables, charts, and modals.
- **Desktop & iPhone 15 Pro Responsive Design**: Spacious multi-column desktop workspace (`1440px` baseline) that adapts into touch-friendly mobile cards, sticky bottom-sheet modals with safe-area padding, and `40–44px` tap targets.
- **JSON Backup & Restore**: Export and restore full application snapshots safely from the workspace.

---

## Getting Started (Local Development)

### Prerequisites

- **Node.js** `20+` (recommended) and **npm**
- A **Supabase** project (optional for offline/local-only use, required for cloud auth, cross-device sync, Admin RBAC, and MCP database queries)

### 1. Clone & Install

```bash
git clone https://github.com/rolaneleazer/BudgetApp2025.git
cd BudgetApp2025
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in the values you need:

```bash
cp .env.example .env
```

At minimum for frontend Supabase sync:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### 3. Run Locally

```bash
npm run dev
```

This launches `server.js` (Express + Vite middleware in development) on `http://localhost:3000`.

### 4. Production Build & Preview

```bash
npm run build
npm start
```

---

## Environment Variables Reference

All variables are listed in `.env.example`. Keep server-side secrets (`SUPABASE_SERVICE_ROLE_KEY`, `MCP_ACCESS_TOKEN`, `MCP_OAUTH_CLIENT_SECRET`, `SMTP_PASS`) strictly on the server or in Vercel Environment Variables—never prefix them with `VITE_`.

| Category | Variable | Required For | Description |
| :--- | :--- | :--- | :--- |
| **Frontend (Client)** | `VITE_SUPABASE_URL` | Cloud Auth & Sync | Public Supabase project URL |
| | `VITE_SUPABASE_ANON_KEY` | Cloud Auth & Sync | Public Supabase anonymous key |
| | `VITE_PUBLIC_URL` | Links / Callbacks | Public base URL of the deployed web app |
| **Server & Admin** | `SUPABASE_URL` | Server / MCP / Admin | Server-side Supabase project URL |
| | `SUPABASE_SERVICE_ROLE_KEY` | Server / MCP / Admin | Elevated server-only Supabase key (never expose to client) |
| | `ADMIN_EMAILS` | Admin Console | Comma-separated list of admin email addresses |
| **MCP & OAuth** | `MCP_ACCESS_TOKEN` | Remote & Local MCP | Long random bearer token protecting the MCP endpoint |
| | `MCP_ALLOWED_HOSTS` | Remote MCP (Vercel) | Allowed public hostnames (e.g. `your-domain.vercel.app`) |
| | `MCP_DEFAULT_USER_ID` | MCP Data Reads | Default Supabase auth user UUID for financial snapshot tools |
| | `MCP_PUBLIC_BASE_URL` | Remote MCP OAuth | Public HTTPS base URL (e.g. `https://your-domain.vercel.app`) |
| | `MCP_OAUTH_CLIENT_ID` | ChatGPT OAuth | OAuth client ID (e.g. `budget-app-2026`) |
| | `MCP_OAUTH_CLIENT_SECRET` | ChatGPT OAuth | Long random OAuth client secret |
| | `MCP_HOST` | Local HTTP MCP Only | Local bind address (e.g. `127.0.0.1`). **Do not set on Vercel.** |
| | `MCP_PORT` | Local HTTP MCP Only | Local MCP HTTP port (e.g. `3333`) |
| **Email Reports** | `SMTP_HOST` | Email Reports | SMTP mail server host |
| | `SMTP_PORT` | Email Reports | SMTP port (e.g. `587` or `465`) |
| | `SMTP_USER` | Email Reports | SMTP username |
| | `SMTP_PASS` | Email Reports | SMTP password or app-specific password |
| | `SMTP_FROM` | Email Reports | Verified sender address (`From:` header) |

---

## Model Context Protocol (MCP) Server & AI Integrations

This repository includes a dedicated MCP server (`mcp/`) supporting both **Stdio** and **Streamable HTTP** transports so AI assistants can securely query your financial snapshots and codebase.

### Available MCP Tools

| Tool | Purpose |
| :--- | :--- |
| `project_overview` | Summarizes package metadata and the app data model |
| `list_project_files` | Lists non-secret project files (blocks `.env`, `.git`, `node_modules`, `dist`) |
| `read_project_file` | Reads a safe text/code file by relative path |
| `search_code` | Searches project text files |
| `budget_data_model` | Describes the Supabase `user_data` schema used by the app |
| `get_budget_app_snapshot` | Reads the full financial profile snapshot across all UI modules |
| `get_budget_module` | Reads a specific module (`dashboard`, `history`, `monthly`, `accounts`, `investments`, `debts`, `credits`, `major`, `calendar`) |
| `get_net_worth` | Computes net worth, debt utilization, and account summaries |
| `select_user_data` | Reads rows from Supabase `user_data` when server-side credentials are set |

### 1. Local Stdio Transport (Gemini CLI, Claude Desktop, Cursor, VS Code)

Add the following to your local MCP client config:

```json
{
  "mcpServers": {
    "budgetapp2025": {
      "command": "node",
      "args": ["/absolute/path/to/BudgetApp2025/mcp/stdio.js"]
    }
  }
}
```

### 2. Local Streamable HTTP Server

Set `MCP_ACCESS_TOKEN`, `MCP_HOST=127.0.0.1`, and `MCP_PORT=3333` in `.env`, then run:

```bash
npm run mcp
```

- Health check: `http://127.0.0.1:3333/health`
- MCP endpoint: `http://127.0.0.1:3333/mcp`

### 3. Vercel Remote MCP Endpoint (ChatGPT & Gemini Spark)

When deployed on Vercel, the remote endpoints are automatically served at:

- **MCP Endpoint**: `https://your-vercel-domain.vercel.app/api/mcp`
- **Health Check**: `https://your-vercel-domain.vercel.app/api/health`

**Required Vercel Environment Variables:**

```bash
MCP_ACCESS_TOKEN=replace-with-a-long-random-token
MCP_ALLOWED_HOSTS=your-vercel-domain.vercel.app
MCP_DEFAULT_USER_ID=your-supabase-auth-user-uuid
MCP_PUBLIC_BASE_URL=https://your-vercel-domain.vercel.app
MCP_OAUTH_CLIENT_ID=budget-app-2026
MCP_OAUTH_CLIENT_SECRET=replace-with-another-long-random-token
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

> Do **not** set `MCP_HOST` on Vercel (that variable is strictly for the standalone local HTTP server).

**ChatGPT OAuth Connector Values (Self-Hosted OAuth):**

```text
Auth URL: https://your-vercel-domain.vercel.app/api/oauth/authorize
Token URL: https://your-vercel-domain.vercel.app/api/oauth/token
OAuth Client ID: budget-app-2026
OAuth Client Secret: <value of MCP_OAUTH_CLIENT_SECRET>
Token endpoint auth method: client_secret_post
Default scopes: project.read
Base scopes: project.read
```

**Gemini Spark Custom Connected App Values (Supabase OAuth):**

```text
Custom App Link: https://your-vercel-domain.vercel.app/api/mcp
Authorization Endpoint: https://<your-supabase-id>.supabase.co/auth/v1/oauth/authorize
Token Endpoint: https://<your-supabase-id>.supabase.co/auth/v1/oauth/token
Client ID: <Client ID from Supabase OAuth App>
Client Secret: <Client Secret from Supabase OAuth App>
```

---

## API Endpoints & Automated Schedules

| Endpoint | Purpose |
| :--- | :--- |
| `GET /api/health` | Serverless health check |
| `GET \| POST /api/mcp` | Remote Streamable HTTP MCP server |
| `GET /api/oauth/authorize` · `POST /api/oauth/token` | OAuth 2.0 authorization & token exchange for MCP connectors |
| `GET /.well-known/oauth-authorization-server` | OAuth metadata discovery (`api/oauth-metadata.js`) |
| `GET \| POST /api/admin/*` | Admin Console user management, RBAC, and diagnostics |
| `GET \| POST /api/admin-tests` | Automated admin & system verification checks |
| `GET \| POST /api/profile` | User profile & metadata API |
| `GET \| POST /api/schedules` | Scheduled report management & daily cron tick (`?action=tick`) |
| `POST /api/send-report` | On-demand SMTP financial report email sender |
| `GET /api/honeypot` | Active decoy endpoint capturing unauthorized probe attempts |

**Vercel Daily Cron (`vercel.json`):**

```json
{
  "path": "/api/schedules?action=tick",
  "schedule": "0 0 * * *"
}
```

---

## Available NPM Scripts

| Script | Command | Description |
| :--- | :--- | :--- |
| `dev` | `npm run dev` | Starts Express + Vite dev server (`server.js`) |
| `build` | `npm run build` | Builds the production Vite bundle into `dist/` |
| `preview` | `npm run preview` | Previews the built bundle locally via Vite |
| `start` | `npm start` | Starts the production Node/Express server |
| `mcp` | `npm run mcp` | Starts the local Streamable HTTP MCP server |
| `mcp:stdio` | `npm run mcp:stdio` | Starts the Stdio MCP server for local AI clients |
| `mcp:dev` | `npm run mcp:dev` | Runs the local HTTP MCP server in watch mode |
| `pre-deploy-check` / `test` | `npm test` | Runs pre-deployment verification checks (`scripts/pre-deploy-check.js`) |
| `pullboard:init` / `tour` / `gate` | `npm run pullboard:gate` | Runs Pullboard spec-driven workflow and deployment gates |
| `sentinel:scan` / `watch` | `npm run sentinel:scan` | Runs Code Sentinel static security & dependency scan (`agent/code-sentinel.js`) |

---

## Vercel Deployment & Security Hardening

`vercel.json` automatically configures production security headers across all routes:

- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`

**Deployment Checklist:**
1. Connect the repository to **Vercel** (Build Command: `npm run build`, Output Directory: `dist`).
2. Add all required environment variables in Vercel Project Settings (keep `SUPABASE_SERVICE_ROLE_KEY`, `MCP_ACCESS_TOKEN`, `MCP_OAUTH_CLIENT_SECRET`, and `SMTP_PASS` marked sensitive and server-only).
3. Verify `GET /api/health` returns `200 OK` after deployment.
4. Confirm Vercel Cron is active if you use automated daily email schedules.
