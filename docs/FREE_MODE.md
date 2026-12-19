# Free Mode / Personal Mode Rules

**Mode now: PERSONAL MODE** — only the owner uses the app, and everything runs on free tiers or on the owner's own computer. Follow these rules in every phase until the production switch is explicitly approved.

Related checklist: [PRODUCTION_SWITCH.md](./PRODUCTION_SWITCH.md)

---

## 1. Personal access control (`APP_MODE` + `ALLOWED_EMAILS`)

- Backend setting `APP_MODE` accepts only `personal` or `production` (default: `personal`).
- In `personal` mode, only emails listed in `ALLOWED_EMAILS` (comma-separated in ignored `backend/.env`) can authenticate with the app. Anyone else is rejected by the backend with `403 EMAIL_NOT_ALLOWED`, and no MongoDB profile or user data is created for them.
- Case and extra spaces in `ALLOWED_EMAILS` are normalized. An empty list in personal mode denies everyone.
- Add the owner's email(s) in `backend/.env` (never commit this file):

```env
APP_MODE=personal
ALLOWED_EMAILS=owner@example.com,second@example.com
```

- In `production` mode the allowlist is ignored and normal verified-email rules apply. Switching to production is tracked in `PRODUCTION_SWITCH.md`.
- Current free-tier limitation: Firebase Auth email/password and Google sign-up happen in the client SDK before the backend is called, so a stranger could technically create a Firebase account shell with the public web config. They cannot access any CSS Rehbar API, profile, data, storage, or AI quota because every authenticated request is rejected at the backend gate. True client-side signup blocking needs production work listed in `PRODUCTION_SWITCH.md`.

---

## 2. Free services only

Use only free tiers or local resources in personal mode:

- **Firebase Auth** — email/password and Google sign-in only; no billing account.
- **MongoDB Atlas free cluster** — 512 MB storage limit, 3 search indexes, no automated backups.
- **Gemini API free tier** — low rate limits; no paid tier or billing.
- **File storage** — local disk (`STORAGE_BACKEND=local`) or MongoDB (`STORAGE_BACKEND=mongodb`), whichever fits the free 512 MB budget.
- Do not enable paid services, add billing accounts, or deploy to paid hosting in personal mode.

---

## 3. Gemini free-tier and AI job rules

- Gemini free tier has low rate limits, and Google may use prompts to improve its products.
- **Send only public or official material** (for example official FPSC papers, public syllabus/curriculum content). Never send real student data, private notes, mistakes, bookmarks, profile data, or account identifiers.
- Every bulk AI job must be built as:
  1. a **resumable queue** (progress saved so a restart continues where it stopped),
  2. a **pause between calls** (`GEMINI_REQUEST_PAUSE_SECONDS`),
  3. **retries with backoff** on failures/rate limits,
  4. a **daily call cap** in settings (`GEMINI_DAILY_CALL_CAP`),
  5. a **saved cache** of completed results so nothing is called twice or paid for twice.
- Settings placeholders exist (`GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_DAILY_CALL_CAP`, `GEMINI_REQUEST_PAUSE_SECONDS`), but AI endpoints currently return sample responses. Do not add real Gemini calls until the queue/cache/cap rules above are implemented.

---

## 4. Backups and Atlas 512 MB check

Atlas free cluster has **no backups**, so export data locally into `data/backups/`:

- Script: `backend/scripts/backup_data.py`
- Output: `data/backups/<database>-<timestamp>/` containing one `.jsonl` file per collection (MongoDB Extended JSON, one document per line) plus `manifest.json` with document counts, file sizes, database stats, and 512 MB usage percentage.
- `data/`, backups, and PDFs are gitignored and must never be committed.

Run from the project root (Git Bash):

```bash
backend/.venv/Scripts/python.exe backend/scripts/backup_data.py
```

Run from the project root (Windows cmd/PowerShell):

```bat
backend\.venv\Scripts\python.exe backend\scripts\backup_data.py
```

Check database size only (fast, no export):

```bash
backend/.venv/Scripts/python.exe backend/scripts/backup_data.py --size-only
```

Equivalent from the `backend/` folder:

```bash
.venv/Scripts/python.exe -m scripts.backup_data
```

- The script prints `storageBudget.usedMB` and `storageBudget.percentUsed` against 512 MB. Review it **after every phase** and include the size in the phase report.
- Backups are local only; copy them somewhere safe if needed. Do not treat this as a restore-tested production backup until `PRODUCTION_SWITCH.md` items are done.

---

## 5. Run locally

- Personal mode runs on this computer only: local FastAPI backend + local Vite frontend + Atlas free cluster + Firebase Auth/Gemini free tiers.
- No hosting, domain, deployment, or Vercel work in personal mode. Existing deployment files are left untouched until production work is approved.

---

## 6. Production switch list

- Keep `PRODUCTION_SWITCH.md` updated in every phase with everything that must change before real students use the app.
- Do not switch `APP_MODE=production` or enable billing/deployment work without explicit owner approval.

---

## 7. Secrets, data, and PDFs

- Never commit `.env`, `.env.*` (except `.env.example`), Firebase service account keys, API keys, or any secret.
- Never commit `data/` (backups, test databases, exports) or PDF files (`*.pdf`).
- Keep secrets in ignored local files or host env vars only; never paste secrets into chat or logs.

---

## Current phase notes

- **2026-12-19 — Stage 4 + personal mode baseline:** `APP_MODE=personal`, `ALLOWED_EMAILS` backend gate, local backup/size script, Gemini free-tier placeholders, and updated ignore rules added. AI features still sample responses; app not deployed in this phase.
- **2026-12-19 — Phase 2: Real tests:** Tests now run entirely on the server. The backend picks approved questions (MPT 200 MCQs across 60/50/50/20/20; Grand Test 100 MCQs across 6 compulsory + selected optionals), records start/expiry times, autosaves answers/flags/current index, resumes attempts after refresh, scores on submit, and stores per-user section scores, weak areas and history. Correct answers (`correctIndex`) and internal `mcqId` are stripped from every active/result/history response. Unlocks come from server `user.createdAt` (MPT after 7 days then weekly cooldown; Grand after 90 days). Personal mode has a server-saved developer lock override (`auto` / `force-locked` / `force-unlocked`); production mode returns `403 DEV_OVERRIDE_DISABLED`. If approved questions are short, the API returns `409 INSUFFICIENT_APPROVED_QUESTIONS` with per-section counts and the UI shows a clear shortage card; questions are never repeated to fill a paper. AI features still sample responses; app not deployed in this phase.
- **Phase 2 official FPSC MPT defaults (2026-12-19):** Read from the FPSC MPT Rules PDF (S.R.O. No. 1516(I)/2021, amending CSS CE Rules 2019): rule 10A sets a single 200-minute MCQ paper of 200 marks, qualifying threshold 33%, topics per Appendix-III (Islamic Studies 20, Urdu 20, English 50, General Abilities 60, General Knowledge 50); the FPSC FAQ confirms at least 33% (66 out of 200) and says attempts do not count toward the three written attempts. No official negative marking is mentioned. Defaults set to 200 MCQs, 200 minutes, 200 marks, pass mark 66, marks per correct 1, negative marking 0 (kept as settings `MPT_PASS_MARK` / `MPT_NEGATIVE_MARKING` etc.). Official links: [MPT Rules PDF](https://www.fpsc.gov.pk/uploads/content/1785754052817_MPT_Rules.pdf), [MPT Rules page](https://www.fpsc.gov.pk/MPTandMAIN?section=MPT%20Rules), [FPSC FAQs API](https://www.fpsc.gov.pk/api/information-desk/entries), [CE-2027 MPT notice](https://www.fpsc.gov.pk/uploads/content/1785753970885_MPT_CE-2027.pdf).
- **Database size check (2026-12-19, after Phase 2):** 0.473 MB used of the 512 MB Atlas free limit (0.092%; 5 collections, 6 documents, 495,616 disk bytes). Backup exported to gitignored `data/backups/css_rehbar-20261219-095316/` (6 documents, 6,326 bytes of JSONL). E2E used the isolated `css_rehbar_test` database and emulator demo project only.
- **Database size check (2026-12-19, Stage 4 baseline):** 0.473 MB used of the 512 MB Atlas free limit (0.092%). Backup exported to gitignored `data/backups/`.
