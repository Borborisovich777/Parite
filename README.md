# Parité

Parité is a mobile-first trip expense splitting app built with React, Vite, TypeScript, and Supabase. It supports private trips, invite-code joins with admin approval, manual exchange rates, personal display currency, service-fee-aware expenses, smart splits, persisted settlements, safe trip lifecycle controls, and CSV export.

## Current Features

- Supabase Auth email/password accounts.
- New-account registration with platform-admin approval before app access.
- Multi-trip workspace switching with `parite_active_member_id` restore.
- Invite-code join flow with admin approval/rejection.
- Member roles with admin promotion and demotion.
- Safe leave, member removal, and close/archive trip flow.
- Closed and closing trips are protected by server-side read-only guards.
- Expenses in AED, CNY, KZT, and USD with trip base-currency accounting.
- Manual trip exchange rates used automatically for expense conversion.
- Optional percentage service fee with fee-aware equal/custom splits.
- Soft-delete expenses and settlement timestamp guard for protected edits/deletes.
- Persisted settlements with receiver/admin confirmation, voiding, and paid/voided history.
- Open balances reconcile paid settlements and ignore voided settlements.
- Per-member display currency preference for read-only display conversion.
- Expenses, balances, and settlements CSV export.
- Full-width app-level error banner for blocking action errors.
- Feature-flagged, stateless receipt scanning with editable item assignment and exact custom splits.

## Prerequisites

- Node.js and npm.
- A Supabase project.
- A Cloudflare account for hosting (the site runs on Cloudflare Workers).

Check local versions:

```bash
node --version
npm --version
```

## Local Setup

Install dependencies:

```bash
npm install
```

Create `.env.local` in the project root:

```bash
VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

Use the Supabase anon key only. Do not put `SUPABASE_SERVICE_ROLE_KEY`, database passwords, or any service credentials in frontend environment variables. Do not commit `.env.local`.

Start the dev server:

```bash
npm run dev
```

Open the URL printed by Vite, usually:

```txt
http://localhost:3000
```

## Supabase Setup

Use the Supabase SQL Editor to run migration SQL. Paste the SQL file contents, not the filename.

### Fresh Project Setup

For a new Supabase project, run the current repair/fresh migration:

```bash
pbcopy < supabase/migrations/202606090001_phase1_contract_repair.sql
```

Paste into **Supabase -> SQL Editor -> New query** and run it. Then reload the PostgREST schema cache:

```sql
notify pgrst, 'reload schema';
```

Then apply the incremental patches listed below in order so the fresh project has the current feature and guard updates.

`supabase/migrations/202606080001_initial_tripbalance.sql` is a legacy early baseline kept for history. Use `202606090001_phase1_contract_repair.sql` for a current fresh setup.

### Existing Project Incremental Setup

If your Supabase project already has the earlier Parité schema, run these incremental patches in order:

1. `supabase/migrations/202606090002_phase45_display_currency.sql`
2. `supabase/migrations/202606100001_phase47b_persisted_settlements.sql`
3. `supabase/migrations/202606100002_phase47b2_settlement_expense_guard.sql`
4. `supabase/migrations/202606100003_phase47c_safe_leave_close.sql`
5. `supabase/migrations/202606100004_phase48b_service_fee.sql`
6. `supabase/migrations/202606110001_phase49_admin_settings.sql`
7. `supabase/migrations/202606110002_phase49a_admin_demotion.sql`
8. `supabase/migrations/202606110003_phase53_usd_currency.sql`
9. `supabase/migrations/202607170001_account_approval.sql`
10. `supabase/migrations/202607170002_voided_settlement_expense_guard.sql`
11. `supabase/migrations/202608300001_receipt_scan_quota.sql`
12. `supabase/migrations/202609080001_private_balance_helpers.sql`

Each patch is intended to be pasted into the Supabase SQL Editor and run once. Most DDL is idempotent where practical. After the final patch, run:

```sql
notify pgrst, 'reload schema';
```

### Required RPC Surface

The current app expects these public RPCs to exist:

- `create_trip_with_admin`
- `get_my_account_access`
- `list_pending_account_access`
- `approve_account`
- `reject_account`
- `request_join_by_invite`
- `load_auth_workspace`
- `list_my_workspaces`
- `claim_legacy_member`
- `load_member_session`
- `approve_member`
- `reject_member`
- `remove_member`
- `promote_member_to_admin`
- `demote_admin`
- `leave_trip`
- `start_trip_closure`
- `approve_trip_closure`
- `cancel_trip_closure`
- `regenerate_trip_invite_code`
- `update_trip_name`
- `update_exchange_rate`
- `update_member_display_currency`
- `create_expense_with_splits`
- `update_expense_with_splits`
- `delete_expense`
- `mark_settlement_paid`
- `void_settlement`
- `get_my_receipt_scan_quota`

`reserve_receipt_scan` is a service-role-only RPC used by the receipt Edge Function. It must not be granted to
browser roles.

### Optional Receipt Import

Receipt import remains off when `VITE_RECEIPT_IMPORT_ENABLED` is absent. For local interface testing, use the
explicit development-only mock; it shows fixed sample rows and does not scan the selected image:

```bash
VITE_RECEIPT_IMPORT_ENABLED=true VITE_RECEIPT_IMPORT_MOCK=true npm run dev
```

For live extraction, set `VITE_RECEIPT_IMPORT_ENABLED=true` in the frontend and leave
`VITE_RECEIPT_IMPORT_MOCK` absent or false. Apply the receipt quota migration first, configure and deploy the
`extract-receipt` Edge Function, and keep Azure plus Supabase service-role secrets only in Supabase Function
Secrets. See [`supabase/functions/extract-receipt/README.md`](supabase/functions/extract-receipt/README.md) for
the provider gate, quota semantics, environment variables, privacy constraints, and verification steps.

You can inspect installed functions with:

```sql
select
  proname,
  pg_get_function_arguments(oid) as args
from pg_proc
where pronamespace = 'public'::regnamespace
order by proname;
```

## Supabase Auth

Open **Authentication -> Providers -> Email** in Supabase.

Turn on **Allow new users to sign up**. Application access is still private: the
account approval migration makes every new account pending until the platform
admin approves it in Parité. Existing accounts remain approved, and the earliest
existing account becomes the initial platform admin. On an empty project, the
first signup becomes the initial admin.

For local testing, disabling email confirmations can make sign-up faster. For production, choose the email confirmation policy you want and test the sign-up flow with that setting enabled.

## Cloudflare Deployment

Production runs at https://parite.xyz on Cloudflare Workers static assets. The Worker is named `parite` in `wrangler.jsonc`; it serves the built `dist` folder, and paths that are not files fall back to `index.html` (`"not_found_handling": "single-page-application"`).

Cloudflare Workers Builds is connected to this GitHub repository:

- Every push to `main`, such as a merged pull request, runs `npm run build` and deploys parite.xyz within a few minutes.
- Every pull request gets a build check, shown as **Workers Builds: parite**.

Set the frontend's variables as build variables of the `parite` Worker in the Cloudflare dashboard, in its Workers Builds settings. Vite writes them into the bundle at build time, so rebuild after changing one:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_ACCOUNT_APPROVAL_MODE=required` after migrations `202607170001` and `202607170002` are applied and verified
- `VITE_RECEIPT_IMPORT_ENABLED=true` only after the receipt function is deployed (see Optional Receipt Import)

To deploy by hand from a machine signed in to the Cloudflare account (`npx wrangler login`):

```bash
npm run deploy
```

To run the production build locally on the Workers runtime:

```bash
npm run preview
```

Response headers are set in `public/_headers`: files in `/assets` have content-hashed names and are cached for a year, `index.html` is revalidated on every visit, and `/promo` images are cached for a day.

Set the Supabase Auth Site URL to the deployed domain and add that domain to the allowed Redirect URLs. Password-reset links return users to the same Parité URL that requested the reset.

Do not add service role keys or database passwords to the Cloudflare build variables: everything in a `VITE_` variable ends up in the public bundle.

## Verification Commands

GitHub Actions runs the type checks, unit tests and production build below on every pull request and every push to `main` (`.github/workflows/checks.yml`).

Run TypeScript checks:

```bash
npm run lint
```

Run unit tests:

```bash
npm test
```

Run a production build:

```bash
npm run build
```

Run the receipt function's type check and tests (Deno 2), from `supabase/functions/extract-receipt`:

```bash
deno task check
deno task test
```

Search for accidental direct table calls:

```bash
rg -n "supabase\.from\(" src supabase
```

Search for old user-facing app names:

```bash
rg -n "SaiHat|Saihat|saihat|TripBalance|Trip Balance|Tripbalance|tripbalance|trip_balance" .
```

The only expected old-name hits are legacy localStorage key strings used for compatibility.

## Static Assets

The landing page shows WebP copies of the PNG captures in `public/promo`, and link previews use `public/promo/parite-og.png`. After re-capturing `product-*.png` (before capturing the `?preview=promo` canvases, which show the WebP screenshots) and again after re-capturing `parite-launch-landscape.png`, regenerate them:

```bash
npm run images
```

The five other PNGs in `public/promo` are posts for social media; nothing on the site links to them. Each is a capture of a `?preview=promo` canvas (development server only) at the canvas's exact size, with the device scale factor set to 1 and the paper grain (`.promo-canvas-grain`) hidden, as for the share image:

| File | Canvas | Size |
|---|---|---|
| `parite-launch-feed.png` | `?preview=promo&format=feed` | 1080×1350 |
| `parite-feature-balances-feed.png` | `?preview=promo&format=feed&screen=balances` | 1080×1350 |
| `parite-feature-members-feed.png` | `?preview=promo&format=feed&screen=members` | 1080×1350 |
| `parite-launch-square.png` | `?preview=promo&format=square` | 1080×1080 |
| `parite-launch-story.png` | `?preview=promo&format=story` | 1080×1920 |

Fonts are self-hosted from `src/assets/fonts`. To change families or weights, edit `FONTS` in `scripts/self-host-fonts.mjs`, then run the command below and check the font preload links in `index.html`:

```bash
npm run fonts
```

`public/_headers` caches the content-hashed files in `/assets/*` for a year and the promo images and icons for a day; `index.html` always revalidates.

## Local Storage And Session Notes

The active app stores only a non-secret active member preference with:

```txt
parite_active_member_id
```

For compatibility, a legacy `tripbalance_active_member_id` value is copied once into `parite_active_member_id` when the new key is missing. The old `tripbalance_member_access_token` key may be read once to claim a legacy member, then removed. Supabase Auth session storage is not cleared by this migration behavior.

## Security Notes

- See [SECURITY.md](SECURITY.md) for public-repository checks and incident cleanup.
- Keep screenshots, receipt photos, browser sessions, and financial exports out of Git.
- Apply migration `202609080001_private_balance_helpers.sql` to remove direct browser access to internal balance and group-statistic helpers.
- The frontend uses only the Supabase anon key.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` in Vite, Cloudflare build variables, browser code, logs, or screenshots.
- Do not commit `.env.local`.
- Do not place database passwords in frontend environment variables.
- The frontend uses RPC-driven access and does not call `supabase.from(...)` directly.
- Server-side RPC validation is the source of truth for permissions and trip lifecycle guards.

## Post-Deployment Test Checklist

### Auth and Workspaces

- Sign up and log in.
- Create a trip.
- Join by invite from another account.
- Admin approves or rejects the pending member.
- Switch trips from the side menu.
- Reload and confirm the active trip restores.
- Log out and confirm the active workspace is cleared.

### Members and Roles

- Promote an approved member to admin.
- Demote another admin back to member.
- Confirm last-admin protections still block unsafe leave/remove/demotion.
- Remove a member only when their open balance is zero.

### Expenses

- Add a no-fee expense.
- Add a service-fee expense.
- Add a non-base-currency expense with an exchange rate.
- Use equal split.
- Use smart custom split.
- Use fee-aware custom split.
- Edit title, amount, currency/rate, payer, date, notes, participants, and split method.
- Delete an expense and confirm it disappears from normal lists, totals, search, and balances.
- Confirm protected edit/delete after a later paid settlement shows a friendly error.

### Balances and Settlements

- Confirm open balances match expected expense splits.
- Confirm a settlement as receiver or admin.
- Refresh and confirm the paid settlement persists.
- Void a settlement as receiver or admin.
- Confirm voided settlements remain in history but do not affect open balances.

### Lifecycle

- Confirm leaving is blocked with an open balance.
- Confirm member removal is blocked with an open balance.
- Confirm trip closure is blocked until everyone is settled.
- Start a close request.
- Approve closure from all currently approved members.
- Confirm closed trips remain visible and read-only.
- Confirm there is no delete-trip action.

### Display, Exchange, and Export

- Set personal display currency and confirm base accounting values remain unchanged.
- Confirm missing display conversion falls back safely.
- Update exchange rates as admin while the trip is active.
- Export expenses CSV.
- Export balances CSV.
- Export settlements CSV.
- Confirm CSV values escape commas, quotes, and newlines.

### UI Reliability

- Confirm the app-level error banner is readable and dismissible.
- Confirm no raw SQL/PostgREST/RPC details appear in user-facing errors.
- Confirm mobile sticky header, bottom nav, modals, and sheets remain usable.
- Confirm ErrorBoundary fallback shows a friendly reload option if a render crash occurs.

## Troubleshooting

If an RPC is missing or a new function signature is not visible to the frontend, reload the Supabase schema cache:

```sql
notify pgrst, 'reload schema';
```

Wait a few seconds, refresh the app, and retry the action.

Account approval temporarily defaults to compatibility mode when the exact
`get_my_account_access` RPC is absent, so deploying the frontend before migration
`202607170001_account_approval.sql` does not lock out signed-in users. While the
migration is absent, every authenticated account follows the legacy access model;
the account-approval queue and platform-admin actions remain unavailable.
After that migration is installed and verified, set
`VITE_ACCOUNT_APPROVAL_MODE=required` in production and redeploy to fail closed if
the account-access RPC ever becomes unavailable.

If create/join/load fails after deployment, check:

- The Cloudflare build variables are set, and the site was rebuilt after they changed.
- `.env.local` is present for local development.
- Supabase Auth settings allow your test flow.
- The current migration path has been applied.
- The browser is logged in when calling auth-required RPCs.
