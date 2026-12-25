# Essentas

Mobile app that cuts home food waste: track food, estimate spoilage, suggest recipes from what's
on hand. Solo portfolio project, PolyForm Noncommercial license.

- `backend/`: FastAPI, Pydantic v2, SQLModel, Alembic. Runs on Cloud Run.
- `mobile/`: Expo (TypeScript, Expo Router). Read `mobile/AGENTS.md` before mobile work.
- Postgres and Auth on Supabase (free tier). LLM is Claude Haiku 5.5.
- Feature status: "Current status" in `README.md`. Update it when a feature is finished.

Read when relevant: [product and UI decisions](docs/frontend-notes.md),
[deployment](docs/deployment.md), [FoodKeeper data](docs/data-sources.md),
[running on a phone](docs/frontend-testing-guide.md).

## Constraints
- **Expo Go only:** no library that needs a development build or custom native code. This overrides
  the build advice in `mobile/AGENTS.md`.
- Out of scope: remote push, payments, social features, web app, on-device ML, a paid Apple account.
- The app talks only to our API, and no secrets ship in it. The one exception is Supabase Auth with
  the publishable key, which is safe only while the Supabase Data API stays disabled.
- Every query on user data must filter by the JWT's `user_id`. Row-level security is on (set by
  `migrations/env.py` after each migration) but only blocks Supabase's Data API: our database
  role bypasses it.
- Layers: `api/` (thin routes) → `services/` → `repositories/`. External services sit behind
  interfaces in `providers/`.
- Per-minute rate limits live in memory, so Cloud Run must stay at 1 instance. Limits on paid
  calls are counted in Postgres, because a restart clears memory.
- Open Food Facts allows 15 product reads/min per IP: check the `products` table first, cache results.
- LLM calls: no extended thinking, structured JSON output, capped `max_tokens`, per-user limits,
  token usage logged, only the inventory fields needed. Spoilage estimates use FoodKeeper rules,
  never the LLM.
- Tests mock every external API and never make paid calls. They run on SQLite, so check
  Postgres-specific behavior separately.
- New settings go in the settings class and `.env.example`.

## Commands
Windows, PowerShell. Backend commands run from `backend/` with `.venv` active.
- Backend checks: `ruff check .`, `ruff format .`, `pytest`
- Mobile checks (from `mobile/`): `npx tsc --noEmit`, `npm run lint`
- Add a mobile package: `npx expo install <package>`
- New migration: `alembic revision --autogenerate -m "..."`, then review the file.
  `alembic upgrade head` changes the live Supabase database.

## Workflow
- **Scope:** a session delivers a complete feature end to end: backend, mobile, tests and docs.
  Split it only if the parts are useful on their own or carry separate risk.
- **Plan once:** for non-trivial work, give a short plan covering design, tradeoffs, edge cases and
  open questions. After I approve it, build the whole thing without stopping between steps. Check in
  only if the plan turns out wrong or a decision is really mine.
- **Verify:** test new behavior, including failure cases and access to another user's data. Run the
  checks for each side you touched, then review your own diff before reporting.
- **Commits:** substantial and self-contained, usually a whole feature or a full layer of one, with
  its tests. Use Conventional Commits. Propose them together at the end and commit after I approve.
  Push only when I ask. No co-author or AI attribution.
- **Ask first:** new dependencies, stack or DB schema changes, deleting files, applying migrations,
  deploys, and real calls to external APIs. An approved plan that names them counts as approval.

## Reporting
Be concise. Skip walkthroughs of routine code. Lead with the result, then cover what applies:
- Bugs, risks and edge cases, including existing ones you noticed
- System design decisions and their tradeoffs (I need to defend them in interviews)
- Security: auth, data isolation, input validation, secrets, LLM prompt injection, cost abuse
- What was tested, what wasn't, and what I should check by hand on a phone
