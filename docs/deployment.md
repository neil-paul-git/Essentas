# Deploying the backend (Google Cloud Run)

The API runs as one small container on Cloud Run in `us-east4` (Virginia), next to the
Supabase database in `us-east-1`. It scales to zero when idle, so normal use fits in the
free tier. The database and auth stay on Supabase; nothing is stored on Cloud Run.

Files involved: `backend/Dockerfile`, `backend/.dockerignore`, `backend/.gcloudignore`.

## 1. One-time setup in the browser

1. Go to <https://console.cloud.google.com> and sign in. Accept the terms.
2. **Billing:** Cloud Run needs a billing account (a card), even for free-tier use.
   Follow the prompt to set one up. If offered the free trial credits, take them.
3. **Project:** top bar → project picker → **New project** → name it `essentas`.
   Note the **Project ID** shown under the name (e.g. `essentas-123456`).
   Check it's linked to billing: menu → **Billing** → "Account management".
4. **Budget alert:** menu → **Billing** → **Budgets & alerts** → **Create budget**.
   Scope: the `essentas` project. Amount: $5. Keep the 50/90/100% email alerts.
   An alert only emails you; it does not stop spending.

## 2. One-time setup: CLI, secrets, Claude API key

Install the gcloud CLI: `winget install Google.CloudSDK` (or the installer from
<https://cloud.google.com/sdk/docs/install>), then open a **new** terminal.

```powershell
gcloud init   # opens the browser to log in; pick the essentas project
# A "Compute Engine API has not been used" error at the end of init is harmless: init only
# wanted a default VM zone. Cloud Run doesn't use Compute Engine; the next line sets its region.
gcloud config set run/region us-east4
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com
```

### Secrets

Secrets live in Google Secret Manager, never in the deploy command or the repo.

| Secret name | Value | Where it comes from |
|---|---|---|
| `database-url` | Session pooler URL (same as `DATABASE_URL` in `backend/.env`) | Supabase dashboard → Connect |
| `anthropic-api-key` | Claude API key (`sk-ant-...`) | Claude Console, see [Claude API key](#claude-api-key) |

**Create each one in the browser** (more reliable than piping values through PowerShell,
which can add a newline or change the encoding): console → **Security** → **Secret
Manager** → **Create secret** → enter the name from the table → paste the value into
**Secret value** → **Create secret**. Check there's no space or newline after the pasted
value; it would become part of the secret.

Let Cloud Run's runtime account read each secret (once per secret):

```powershell
$num = gcloud projects describe (gcloud config get-value project) --format="value(projectNumber)"
gcloud secrets add-iam-policy-binding database-url --member="serviceAccount:$num-compute@developer.gserviceaccount.com" --role="roles/secretmanager.secretAccessor"
gcloud secrets add-iam-policy-binding anthropic-api-key --member="serviceAccount:$num-compute@developer.gserviceaccount.com" --role="roles/secretmanager.secretAccessor"
```

To change a secret later (new DB password, rotated key): open it in Secret Manager →
**New version** → paste → **Add new version**, then redeploy so the service reads it.
Disable the old version once the new one works.

### Build permission

Let the same account build from source (read the uploaded zip, push the image, write logs).
New projects no longer give it these rights automatically, and without this the deploy fails
with `does not have storage.objects.get access`:

```powershell
gcloud projects add-iam-policy-binding (gcloud config get-value project) --member="serviceAccount:$num-compute@developer.gserviceaccount.com" --role="roles/run.builder"
```

### Claude API key

Recipe suggestions call Claude Haiku. Set this up at <https://platform.claude.com>
(the Claude Console, a separate account from claude.ai):

1. **Workspace:** Settings → Workspaces → create `essentas`. Its usage and costs show
   separately, and its limits apply only to this app.
2. **Spend limit:** on that workspace, a monthly limit of about $5. One suggestion costs
   roughly $0.0007 (≈1.5k input + 1k output tokens), so even the app's global cap of
   200 calls/day stays near $4/month. Reaching the limit means something is wrong.
3. **Billing:** a small prepaid balance with auto-reload **off**, so the balance is a
   hard ceiling too.
4. **Key for Cloud Run:** API keys → **Create key** → **Somewhere else**.
   - **Name:** `essentas-cloud-run` (named after where it runs, so the usage page shows
     which deployment spent what, and you know which one to revoke).
   - **Expires:** 1 year. It can't be changed later; put a reminder to rotate it.
   - **Linked account:** a service account (e.g. `essentas-api`) if you can create one;
     otherwise yourself. Not "Not linked" (legacy).
   - **Scope:** the `essentas` workspace, not Organization.
   - The key is shown once: paste it straight into the `anthropic-api-key` secret above.
     Never into `.env` files that get committed, chat, or a screenshot.
5. **On your own PC, no key:** pick **Your own machine** in that dialog and run
   `ant auth login` (choose the `essentas` workspace). Leave `ANTHROPIC_API_KEY` empty in
   `backend/.env`; the SDK finds the sign-in.

If a key leaks: revoke it in the Console, create a new one, add it as a new secret
version, redeploy.

Later option: the **Cloud or Kubernetes** tile (Workload Identity Federation) lets Cloud
Run authenticate with its Google identity, so there's no key to store or rotate. It needs
a dedicated Cloud Run service account, the `google-auth` package and a small change in
`app/providers/llm.py`.

## 3. Deploy (every time)

From `backend/`. If the change includes a migration, run `alembic upgrade head` first,
so the database is ready before the new code goes live.

```powershell
gcloud run deploy essentas-api --source . --allow-unauthenticated --max-instances 1 --min-instances 0 --memory 512Mi --set-env-vars "ENVIRONMENT=prod,SUPABASE_URL=https://viozefovndiqgbjzxajc.supabase.co" --set-secrets "DATABASE_URL=database-url:latest,ANTHROPIC_API_KEY=anthropic-api-key:latest"
```

`--set-secrets` replaces the whole list each time, so always pass every secret.

The first run asks to create an Artifact Registry repository: answer yes. It uploads
`backend/` (minus `.gcloudignore`), builds the `Dockerfile` with Cloud Build, and prints
the **Service URL** (`https://essentas-api-....us-east4.run.app`). It stays the same on
later deploys. If your Supabase project uses the legacy HS256 secret, store it the same
way and add `SUPABASE_JWT_SECRET=<secret-name>:latest` to `--set-secrets`.

Why these flags:
- `--allow-unauthenticated`: turns off Google's IAM login in front of the service, which
  the phone can't do. Our own Supabase JWT check still protects every route but `/health`.
- `--max-instances 1`: the Open Food Facts limiter and the per-minute limits per user live
  in memory (`app/core/rate_limit.py`), so a second instance would double the real limits.
  Also caps cost. The daily recipe limits are counted in Postgres (`recipe_usage`), because
  an idle instance is stopped and would forget them.
- `--min-instances 0`: free when idle; the first request after a break waits a few seconds.

### Database access

The API is the only way to the data, so Supabase's public API roles (`anon`,
`authenticated`) get nothing, even if the Data API is ever switched on:

- **Row-level security (RLS) is on for every table, with no policies.** `migrations/env.py`
  turns it on after each migration, in the same transaction, so a new migration needs no RLS
  code. Supabase's "RLS enabled, no policy" notice is expected.
- **Those roles have no rights on our tables**, including future ones. That was a one-time
  migration (`revoke_data_api_access`).

The API connects as `postgres`, which bypasses RLS. So RLS does not separate our users from
each other: every query must still filter by `user_id`. Create tables with migrations, not in
the dashboard, where RLS would stay off until the next migration.

To check, run this in the SQL Editor. Every row should be `true, false`:

```sql
select relname, relrowsecurity as rls_on,
       has_table_privilege('anon', oid, 'select,insert,update,delete')
         or has_table_privilege('authenticated', oid, 'select,insert,update,delete')
         as public_access
from pg_class
where relnamespace = 'public'::regnamespace and relkind = 'r';
```

## 4. Check it

- Browser: `<service-url>/api/v1/health`, then `<service-url>/api/v1/health/db`.
- Logs: console → **Cloud Run** → `essentas-api` → **Logs**.
- Mobile: set `EXPO_PUBLIC_API_URL=<service-url>` in `mobile/.env` and restart with
  `npx expo start -c`.

## 5. Keep it free

- Each deploy stores a new image in Artifact Registry (0.5 GB free). Console →
  **Artifact Registry** → `cloud-run-source-deploy` → **Edit** → add a cleanup policy:
  "Keep most recent versions: 3" plus a "Delete" policy for anything older than 7 days.
- Don't turn on "CPU always allocated" or minimum instances; both bill while idle.

## Troubleshooting

- **Build fails with a permission error** (e.g. `storage.objects.get`): run the
  `roles/run.builder` command from step 2, wait a minute, deploy again.
- **Container failed to start:** read the Logs tab. Usually a missing setting (Pydantic
  names the field) or a typo in the secret.
- **Recipe suggestions return 500:** Logs tab, look for the Anthropic error. An
  authentication error means a wrong, revoked or expired key (or a stray newline in the
  secret); a billing error means the prepaid balance or the workspace spend limit ran out.
  A 503 is different: Anthropic was down or slow, and the app can retry.
- **`/health` works but `/health/db` returns 503:** use Supabase's Session pooler URL.
  The direct connection is IPv6-only and Cloud Run connects over IPv4.
