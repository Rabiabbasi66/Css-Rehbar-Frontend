# Production Switch Checklist

Everything that must change before **real students** can use the app. Personal mode uses free tiers only and runs locally; this file is updated in every phase. Do not execute these items without explicit owner approval.

## Access control and auth

- [ ] Set backend `APP_MODE=production` and confirm personal allowlist (`ALLOWED_EMAILS`) is ignored/removed from production config.
- [ ] Decide real signup policy: verified email required, Google allowed, admin promotion process, and account support/contact path.
- [ ] Add signup abuse protection (Firebase App Check / blocking functions or equivalent) so strangers cannot create Firebase accounts with the public web config.
- [ ] Review rate limits for multi-user traffic (move from in-memory to a shared store such as Redis if needed).
- [ ] Confirm admin role checks use MongoDB roles only and audit logs are reviewed.
- [ ] Replace/disable demo E2E Firebase project and test accounts; remove test admin credentials from any local scripts.
- [ ] Remove or protect local-only admin/backup scripts on production servers.

## Free-tier limits and infrastructure

- [ ] Choose paid/managed MongoDB tier (or confirm backup/retention plan) once data exceeds the 512 MB free cluster or needs backups.
- [ ] Configure automated backups and perform a real restore test (Atlas backups or off-machine backup schedule); local `data/backups/` is not enough.
- [ ] Move uploaded PDF storage from MongoDB free cluster to object storage (or a dedicated storage service) and migrate existing files; keep the replaceable `FileStorage` interface.
- [ ] Confirm database size, search index count (free tier allows 3), and network/bandwidth quotas.
- [ ] Set up monitoring, uptime checks, error tracking, and log retention.

## AI / Gemini

- [ ] Replace sample AI responses with real Gemini integration only after the resumable queue, pause between calls, backoff retries, daily cap, and saved cache are implemented with persistent storage.
- [ ] Decide Gemini paid tier/billing and data processing policy; never send real student data without consent.
- [ ] Add explicit user consent, AI disclosure, report/feedback flow, and prompt-injection/output validation.
- [ ] Tune `GEMINI_DAILY_CALL_CAP`, pause, retry limits, and cache storage for production usage; monitor usage/cost.

## Hosting, deployment, and domain

- [ ] Host frontend and backend on approved production infrastructure; set up custom domain and HTTPS.
- [ ] Set `ENVIRONMENT=production` (disables `/docs`, `/redoc`, `/openapi.json` and hides readiness details).
- [ ] Set `CORS_ORIGINS` to the exact production frontend origin(s) with no wildcard.
- [ ] Store all secrets in host secret env vars (never in Git); rotate any secret ever exposed.
- [ ] Configure production `VITE_API_BASE_URL` and Firebase env values; verify Google sign-in authorized domains.
- [ ] Configure Firebase project, MongoDB network access, health checks, deploy pipeline, and rollback plan.
- [ ] Remove Vercel/serverless-specific tweaks that are no longer needed, or confirm the chosen platform supports persistent storage and long-running jobs.

## Security and privacy

- [ ] Full security review: input validation, authn/authz on every route, rate limiting, CORS, file upload validation, PDF serving headers, no answer leakage before submission.
- [ ] Confirm no secrets, `.env`, `data/`, backups, or PDFs are tracked in Git history.
- [ ] Add privacy policy, terms, data retention and account deletion verification, and student data handling rules.
- [ ] Verify past-paper sources are official/public only and comply with copyright/usage rules.
- [ ] Add abuse reporting, moderation workflow for admin-uploaded content and approved MCQs.
- [ ] Decide whether uploaded PDFs need malware scanning/size quotas per user.

## Operations

- [ ] Document production backup schedule, restore procedure, and who runs it.
- [ ] Add database size monitoring against the chosen plan; alert before quota limits.
- [ ] Add incident response, support contact, and rollback steps.
- [ ] Run full backend, frontend, and browser E2E suites against a production-like environment.

## Phase additions

### 2026-12-19 — Stage 4 + personal mode baseline

- Personal mode gate (`APP_MODE=personal`, `ALLOWED_EMAILS`) added; production must switch to `APP_MODE=production` and handle open signup protection.
- Stage 4 PDF upload/past papers can store bytes in MongoDB or local disk; production should move PDF bytes to object storage and migrate existing uploads.
- MCQ approval is server-side and verified; production needs moderation review and student-visible content policy.
- Local JSON backup script added; production needs automated off-machine backups and a tested restore procedure.
- Gemini free-tier settings placeholders added; AI endpoints remain sample responses and must not go live until queue/cache/cap and privacy rules are implemented.

### Study-notes sources and `personal_only` licences

- The study-notes source library (`data/sources/library.jsonl`) tags every
  source with `useScope`: `production_ok` (official sources, CC BY,
  public domain), `personal_only` (NC / SA licences — most OpenStax books,
  Wikipedia/Wikibooks gap-fill pages) or `blocked`.
- Lessons drafted from `personal_only` sources are stored with
  `sourceScope: "personal_only"` and are only produced while
  `APP_MODE=personal`.
- **Before public launch**, list and remove all personal-only material:

  ```bash
  backend/.venv/Scripts/python.exe backend/scripts/purge_personal_only.py --list
  backend/.venv/Scripts/python.exe backend/scripts/purge_personal_only.py --apply
  ```

  This removes `personal_only` records from the source library,
  deletes `study_notes` built from them, and deletes matching embedding
  docs. Verify the `--list` output first; raw files under
  `data/sources/raw/` are gitignored and may be deleted manually.

### 2026-12-19 — Phase 2: Real tests

- Tests are now server-side (`exam_attempts`, `weak_areas` collections keyed by `uid`): question selection from approved MCQs only, server start/expiry times, autosave/resume, server scoring, section scores, weak areas and history. Ensure these collections are included in production backup/restore tests and account-deletion verification.
- Defaults follow official FPSC MPT rules (200 MCQs, 5 sections 60/50/50/20/20, 200 minutes, 200 marks, pass mark 66, marks per correct 1, negative marking 0). Grand Test defaults: 100 MCQs, 180 minutes, 100 marks, pass mark 40, weak threshold 45%, weak weight 2 vs normal 1. These are settings (`MPT_*`, `GRAND_*`, `EXAM_*`) and must be reviewed/approved before production; negative marking remains configurable.
- Personal-only developer lock override (`PUT /api/tests/dev-override`, stored in `users.settings.devLockOverride`) is disabled automatically when `APP_MODE=production` (`403 DEV_OVERRIDE_DISABLED`). Production must confirm no test profile has a stale override value and keep the endpoint disabled.
- `APP_MODE=production` ignores `ALLOWED_EMAILS`; the frontend now relies entirely on server test endpoints (no client-side question bank/scoring/localStorage test state for runtime). Remove any legacy local test keys from production user browsers only if desired; logout/account deletion already clears them.
- Correct answers are stripped from active, resume, submit-result, history and submitted-attempt GET responses; production security review should re-verify no `correctIndex`/`mcqId` leakage, attempt ownership isolation (`404 ATTEMPT_NOT_FOUND`), expiry auto-submit behavior, and rate limits for start/autosave/submit endpoints.
- Shortage behavior is explicit (`409 INSUFFICIENT_APPROVED_QUESTIONS` with per-section counts; no question repeats). Production needs an admin content workflow to keep at least the required approved MCQ pool per MPT section and per Grand Test subject before enabling real exams.
- E2E verified on Firebase Auth Emulator demo project (`demo-css-rehbar-e2e`) and isolated MongoDB `css_rehbar_test` only; production must rerun equivalent server/API/browser checks against the production-like environment and never reuse test accounts or test database.
