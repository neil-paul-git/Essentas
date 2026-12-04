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

## 2. One-time setup on the PC (PowerShell)

Install the gcloud CLI: `winget install Google.CloudSDK` (or the installer from
<https://cloud.google.com/sdk/docs/install>), then open a **new** terminal.

```powershell
gcloud init   # opens the browser to log in; pick the essentas project
# A "Compute Engine API has not been used" error at the end of init is harmless: init only
# wanted a default VM zone. Cloud Run doesn't use Compute Engine; the next line sets its region.
gcloud config set run/region us-east4
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com
```

**Store `DATABASE_URL` as a secret** (the same Session pooler URL as in `backend/.env`).
`Read-Host` keeps the password out of your shell history. The file is written without a
trailing newline or BOM, which would otherwise become part of the secret.

```powershell
$db = Read-Host "Paste DATABASE_URL"
Set-Content -Path "$env:TEMP\db-url.txt" -Value $db -NoNewline -Encoding ascii
gcloud secrets create database-url --data-file="$env:TEMP\db-url.txt"
Remove-Item "$env:TEMP\db-url.txt"
```

Let Cloud Run's runtime account read it:

```powershell
$num = gcloud projects describe (gcloud config get-value project) --format="value(projectNumber)"
gcloud secrets add-iam-policy-binding database-url --member="serviceAccount:$num-compute@developer.gserviceaccount.com" --role="roles/secretmanager.secretAccessor"
```

Let the same account build from source (read the uploaded zip, push the image, write logs).
New projects no longer give it these rights automatically, and without this the deploy fails
with `does not have storage.objects.get access`:

```powershell
gcloud projects add-iam-policy-binding (gcloud config get-value project) --member="serviceAccount:$num-compute@developer.gserviceaccount.com" --role="roles/run.builder"
```

To change the secret later: same `Set-Content` step, then
`gcloud secrets versions add database-url --data-file=...`, then redeploy.

## 3. Deploy (every time)

From `backend/`. If the change includes a migration, run `alembic upgrade head` first,
so the database is ready before the new code goes live.

```powershell
gcloud run deploy essentas-api --source . --allow-unauthenticated --max-instances 1 --min-instances 0 --memory 512Mi --set-env-vars "ENVIRONMENT=prod,SUPABASE_URL=https://viozefovndiqgbjzxajc.supabase.co" --set-secrets "DATABASE_URL=database-url:latest"
```

The first run asks to create an Artifact Registry repository: answer yes. It uploads
`backend/` (minus `.gcloudignore`), builds the `Dockerfile` with Cloud Build, and prints
the **Service URL** (`https://essentas-api-....us-east4.run.app`). It stays the same on
later deploys. If your Supabase project uses the legacy HS256 secret, store it the same
way and add `SUPABASE_JWT_SECRET=<secret-name>:latest` to `--set-secrets`.

Why these flags:
- `--allow-unauthenticated`: turns off Google's IAM login in front of the service, which
  the phone can't do. Our own Supabase JWT check still protects every route but `/health`.
- `--max-instances 1`: the Open Food Facts rate limiter lives in memory
  (`app/core/rate_limit.py`), so a second instance would double the real rate. Also caps cost.
- `--min-instances 0`: free when idle; the first request after a break waits a few seconds.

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
- **`/health` works but `/health/db` returns 503:** use Supabase's Session pooler URL.
  The direct connection is IPv6-only and Cloud Run connects over IPv4.
