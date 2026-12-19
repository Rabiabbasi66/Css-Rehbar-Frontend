# CSS Rehbar — Handoff Report (2026-12-19)

Ye file pichle agent ke kaam ka audit hai. Sab se pehle yeh zaroori baat:

- Repo do alag git repos mein hai: **frontend** (`D:\CSS Rehbar`, GitHub: Css-Rehbar-Frontend) aur **backend** (`D:\CSS Rehbar\backend`, GitHub: Css-Rehbar-Backend). `backend/` parent repo mein gitignored hai.
- Brief mein `content-pipeline` branch aur `docs/PIPELINE_STATUS.md` likha tha — **dono maujood nahi**. Sirf `main` branch hai (frontend: 2 commits, backend: 1 commit).
- Backend repo mein Phase 2 aur Phase 3 ka **saara kaam uncommitted** pada hai (`git status`: ~15 modified + 13 untracked files, sab `main` par). Ye commit karna baaki hai.

---

## 1. Architecture (short)

- **Frontend**: React 18 + Vite, JavaScript, CSS Modules, Three.js hero scene, Firebase client SDK (email/password + Google), React Router. Services `src/services/` mein hain.
- **Backend**: FastAPI + MongoDB (PyMongo) + Firebase Admin SDK. Auth har request par Firebase ID token verify hota hai; role aur data server-side MongoDB se aate hain.
- **Database (Atlas free, 512 MB)**: collections — `users`, `study_plans`, `mistakes`, `bookmarks`, `exam_attempts`, `ai_messages`, `weak_areas`, `curriculum_subjects`, `past_papers`, `admin_mcqs`, `role_audit_log`. (`past_questions` abhi exist nahi karta.)
- **Modes**: `APP_MODE=personal` (default) — sirf `ALLOWED_EMAILS` wali emails allowed; `production` — normal rules (abhi switch nahi karna).
- **Storage**: PDFs `STORAGE_BACKEND=mongodb` ya `local` mein (`backend/app/services/file_storage.py`).

## 2. Phase 3 — kya maujood hai (audit ka natija)

Teen files bani hui hain lekin **inhein koi script, endpoint ya test use nahi karta**:

| File | Kya karta hai | Haalat |
|---|---|---|
| `backend/app/services/past_paper_extraction.py` | PDF se text: `pdftotext -layout` → `pypdf` fallback → OCR (sirf jab text layer na ho). OCR output `.ocr` flag ke saath. | **Kaam karta hai** — maine 200 real PDFs par test kiya, sab `pdftotext-layout` se nikla, kisi ko OCR ki zaroorat nahi padi. Lekin `pdftotext`/`tesseract` is machine par installed nahi — pypdf fallback kaafi hai. |
| `backend/app/services/past_paper_parser.py` | Text ko questions mein todta hai (number, marks, section, MCQ/descriptive, year, page). Answers invent nahi karta. | **Kaam karta hai** lekin language papers (Arabic, Balochi, Pashto, Persian, Punjabi, Sindhi, Urdu Literature) par **0 questions** nikalte hain — unka format alag hai (RTL/numering). 2023 papers mein sirf descriptive hain (MCQ alag se shayad publish hue the). |
| `backend/app/data/past_paper_topics.py` | Har subject ke liye keyword-based topic rules + `tag_with_code()`. | **Kaam karta hai** (import par taxonomy coverage validate hoti hai). Lekin kahin call nahi hota — na code-tagger pipeline mein, na AI queue. |

**Jo nahi hai (Phase 3 adhura):**
- Download script nahi (lekin 229 PDFs pehle se `data/past_papers/raw/` mein mojood hain + `manifest.csv` — lagta hai pichle agent ne manually/ad-hoc download kiye the; script repo mein nahi).
- `data/past_papers/text/` folder nahi — extraction kabhi run nahi hui.
- `past_questions` collection / import script nahi.
- Tagging queue, AI fallback, cache, daily cap — kuch implement nahi.
- Topic frequency report script nahi.
- Phase 3 code ke liye **koi test nahi**.
- `pypdf` venv mein installed hai lekin `requirements.txt` / `requirements-dev.txt` mein **nahi likha** — fresh install par extraction toot jayegi. Ye bug fix karna zaroori hai.

## 3. Phase 1 status (correcting the brief)

- 229 official FPSC PDFs already downloaded hain: `data/past_papers/raw/` (26 MB), saalon 2023–2026, `manifest.csv` mein source_url ke saath. Sab files `%PDF` header verify ki — koi corrupt/error page nahi.
- Lekin ye PDFs **app mein import nahi hue** — `past_papers` MongoDB collection mein admin-upload flow hai, lekin in 229 files ka import script nahi bana. (Confirm karna hoga ke aap chahte hain ke yeh `past_papers` collection mein jayein ya sirf pipeline ke liye local rahen.)

## 4. Test results (is audit mein chalaye gaye)

| Suite | Result |
|---|---|
| Backend `pytest` (`backend/.venv`) | **129 passed**, 0 failed |
| Frontend `vitest` (`npm test`) | **106 passed**, 0 failed |
| Frontend build (`npm run build`) | **OK** (warning: `BookStepsScene` chunk 825 kB — performance note, failure nahi) |
| E2E `npm run test:e2e` (Firebase Auth Emulator + `css_rehbar_test` DB + real Chrome) | **13/13 PASS** |
| E2E `npm run test:e2e:admin` | **Nahi chala sakta** — iske liye real Firebase accounts chahiye (`E2E_ADMIN_EMAIL`/`E2E_ADMIN_PASSWORD`/`E2E_STUDENT_*` env vars) aur running backend. Ye aapke real setup par manually chalana hoga. |

## 5. Kaise chalayein

```bash
# Backend (alag terminal) — pehle backend/.env mein MONGODB_URI, ALLOWED_EMAILS etc. bharo
cd backend
.venv/Scripts/python.exe -m uvicorn app.main:app --reload --port 8000

# Frontend
cd "D:\CSS Rehbar"
npm run dev        # Vite dev server (default 5173)
```

Heavy/local jobs (backup, seed, e2e DB reset):
```bash
backend/.venv/Scripts/python.exe backend/scripts/backup_data.py            # backup + 512MB size check
backend/.venv/Scripts/python.exe backend/scripts/backup_data.py --size-only
backend/.venv/Scripts/python.exe -m scripts.seed_curriculum                # backend/ folder se
backend/.venv/Scripts/python.exe backend/scripts/admin_role.py promote --email user@example.com
```

## 6. Environment variables (names only — values .env mein)

Backend (`backend/.env`, template `backend/.env.example`):
`ENVIRONMENT`, `APP_MODE`, `ALLOWED_EMAILS`, `HOST`, `PORT`, `LOG_LEVEL`, `CORS_ORIGINS`, `MONGODB_URI`, `MONGODB_DB_NAME`, `FIREBASE_PROJECT_ID`, `GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `STORAGE_BACKEND`, `STORAGE_LOCAL_PATH`, `MAX_PDF_BYTES`, `RATE_LIMIT_ENABLED`, `RATE_LIMIT_DEFAULT`, `RATE_LIMIT_WRITE`, `RATE_LIMIT_ADMIN_UPLOAD`, `RATE_LIMIT_AI`, `RATE_LIMIT_STORAGE_URI`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_DAILY_CALL_CAP`, `GEMINI_REQUEST_PAUSE_SECONDS`, aur test settings `MPT_*`, `GRAND_*`, `EXAM_*`.

Frontend (`.env`, template `.env.example`):
`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID`, `VITE_API_BASE_URL`, aur emulator ke liye `VITE_FIREBASE_AUTH_EMULATOR_HOST`.

## 7. Kya done hai / kya nahi

**Done (verified):** real Firebase login, server-side roles, personal mode + `ALLOWED_EMAILS`, study plan + subject rules, curriculum (MongoDB seed), mistakes/bookmarks per user, admin PDF upload + MCQ approve/reject, server-side MPT (200 MCQ) aur Grand Test (timing, autosave, resume, server marking, answers hidden, MPT pass 66, negative 0), account deletion, rate limiting, backup script, E2E suite (emulator + test DB).

**Partly done:** Phase 3 libraries (upar section 2).

**Not done:** past papers ka app-import, notes library, `past_questions` collection, question splitting pipeline run, topic tagging + AI queue, topic frequency report, RAG, MCQ pipeline (past-paper MCQs se), AI features (abhi sample responses — `src/services/aiSampleService.js`).

## 8. Known risks / issues

1. **Backend repo mein ~28 files uncommitted** — Phase 2/3 ka sara kaam loss ho sakta hai; pehle commit/branch chahiye.
2. `pypdf` requirements mein missing (section 2).
3. Language papers parser se nahi nikalte — unke liye format-specific rules ya OCR+manual review chahiye hoga.
4. 2023 papers descriptive-only lagte hain; MCQ coverage ke liye confirm karna hoga ke FPSC ne alag MCQ PDFs diye the (manifest mein nahi hain).
5. Atlas 512 MB free tier — `past_questions` collection (~ hazaron docs) fit hai lekin size monitor karte rehna; `backup_data.py --size-only` se check.
6. OCR tools (`pdftotext`, `pdftoppm`, `tesseract`) is machine par nahi — abhi zaroorat nahi padi, lekin scan-only PDFs aane par Windows par poppler+tesseract install karna hoga.
7. Gemini AI abhi sample mode mein; real calls ke liye FREE_MODE.md ke queue/cache/cap rules pehle implement karne hain.
8. `npm run build` mein bada Three.js chunk (825 kB) — baad mein code-split karna better hoga.
