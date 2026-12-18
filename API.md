# CSS Rehbar Backend API Specification

This document defines the backend contract required to replace the marked sample services in `/src/services/`.

---

## 1. Authentication & Role Enforcement

- **Auth Provider:** Firebase Authentication (Email/Password, Google OAuth, Password Reset, Email Verification) or equivalent JWT bearer auth.
- **Header:** `Authorization: Bearer <ID_TOKEN>`
- **Roles:**
  - `student`: Access to study plan, curriculum, past papers, current affairs, tests, mistake notebook, bookmarks, Ask AI, and own profile/account deletion.
  - `admin`: All `student` permissions plus PDF upload/tagging and MCQ approval endpoints.
- **Role Assignment (Server Only):** The client never chooses or sends a role. Registration (email/password or Google) **always** creates a MongoDB `student` with a server-set `createdAt`; any `role`, `createdAt`, `uid` or `emailVerified` sent by the client must be ignored. Only the server can grant `admin` — the role is stored in MongoDB and enforced from the database, not from client input or token claims.
- **Verified Email:** Study features require a verified email. Google accounts are treated as verified. Unverified accounts can read `GET /api/me` and delete their account, but study endpoints, writing settings, and admin routes return `403 EMAIL_NOT_VERIFIED`.
- **Role Management CLI:** Admins are real Firebase accounts promoted server-side with `backend/.venv/Scripts/python.exe backend/scripts/admin_role.py promote --email user@example.com` (use `demote` to revoke). Each change is appended to the `role_audit_log` collection. The user must sign in once before promotion so their MongoDB profile exists.
- **Curriculum Seed CLI:** Load the default curriculum with `backend/.venv/Scripts/python.exe -m scripts.seed_curriculum` from `/backend`. The command is idempotent and only replaces subjects marked with the default seed key.
- **Ownership & Input Limits:** All study plan, mistake, and bookmark data is keyed by the verified token's `uid`. Client-supplied owner fields are rejected with `422`, and every read/update/delete filters by the token's `uid`. Write request bodies are capped at 64 KB (`413 PAYLOAD_TOO_LARGE`) and fields have strict length limits.
- **Production Hardening:** Set `ENVIRONMENT=production` on the server to disable `/docs`, `/redoc`, `/openapi.json` and to hide detailed readiness checks from `/api/health/ready`.

### Standard Error Shape
```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Admin role required for this operation."
  }
}
```

---

## 2. Profile & Account Endpoints

### `GET /api/me`
- **Role:** `student` | `admin`
- **Auth:** Valid, non-revoked Firebase ID token. Unverified email accounts may read this endpoint so the app can show verification status.
- **Response (`200`):**
```json
{
  "uid": "usr_123",
  "name": "Ayesha Khan",
  "email": "ayesha@example.com",
  "role": "student",
  "emailVerified": true,
  "createdAt": "2026-12-10T08:00:00Z",
  "settings": {
    "attemptYear": "2027",
    "dailyHours": "4"
  }
}
```
- On first login the server creates the MongoDB user with role `student` and server-set `createdAt`. Client-sent role, uid, verification, or createdAt values are ignored.

### `PATCH /api/me/settings`
- **Role:** `student` | `admin` with a verified email (Google accounts count as verified). Unverified users receive `403 EMAIL_NOT_VERIFIED`.
- **Request:**
```json
{
  "attemptYear": "2027",
  "dailyHours": "5"
}
```
- **Validation:** `attemptYear` must be a 4-digit string year (2024–2100); `dailyHours` must be a whole-number string from `"1"` to `"16"`. Unknown fields are ignored.
- **Response (`200`):** Updated user object.

### `DELETE /api/me`
- **Role:** `student` | `admin`
- **Behavior:** Removes MongoDB data owned by the user, then deletes the Firebase Auth user. Safe to retry after a partial failure.
- **Response (`200`):**
```json
{
  "deleted": true
}
```
- If one step fails, the API returns `503` with `error.code: "ACCOUNT_DELETION_INCOMPLETE"` and `error.details: { "retryable": true, "steps": { "mongodb": "failed|deleted", "firebase": "not_attempted|failed" } }`. The frontend keeps the session open and offers a retry.

---

## 3. Study Plan, Subject Choice & Level Test

All endpoints in this section require a verified `student` or `admin` user and operate only on the token's own `uid`. Unknown body fields (including `uid`) are rejected with `422 VALIDATION_ERROR`.

### `GET /api/study-plan`
- **Role:** verified `student` | `admin`
- **Behavior:** Returns the user's plan, creating the default plan on first read.
- **Response (`200`):**
```json
{
  "selectedOptionalIds": ["international-relations", "constitutional-law", "gender-studies", "public-administration", "history-usa"],
  "onboardingStep": "dashboard",
  "levelTestResult": {
    "skipped": false,
    "score": 3,
    "total": 4,
    "level": "Strong Foundation"
  },
  "targetExamDate": "2027-02-15",
  "todayTaskDone": false,
  "streakDays": 4,
  "completedUnits": 3,
  "totalPlannedUnits": 12,
  "nextTestTitle": "Compulsory Baseline Diagnostic (20 MCQs)"
}
```

### `PUT /api/study-plan/subjects`
- **Role:** verified `student` | `admin`
- **Validation (Backend Enforced):**
  - Optional subjects must total **exactly 600 marks**.
  - **Group I:** at most one 200-mark subject.
  - **Group II:** either one 200-mark subject, or up to two 100-mark subjects (not both).
  - **Groups III–VII:** at most one 100-mark subject each.
  - Duplicate or unknown subject IDs are rejected.
  - Reject with `422` and `error.code: "INVALID_SUBJECT_SELECTION"`, a clear `error.message`, and `error.details: { "errors": [...], "marks": 400, "remainingMarks": 200 }` when any rule fails. Nothing is saved on validation failure.
- **Request:**
```json
{
  "selectedOptionalIds": ["international-relations", "physics", "public-administration", "constitutional-law"]
}
```
- **Response (`200`):** Updated study plan object.

### `GET /api/study-plan/level-test`
- **Role:** verified `student` | `admin`
- **Response (`200`):** `{ "questions": [{ "id": "lt-1", "area": "...", "prompt": "...", "options": ["..."] }] }`. Correct answers are never sent; scoring happens on the server.

### `POST /api/study-plan/level-test`
- **Role:** verified `student` | `admin`
- **Request:**
```json
{
  "skipped": false,
  "answers": {
    "lt-1": 1,
    "lt-2": 0
  }
}
```
- Use `{ "skipped": true, "answers": {} }` to skip. Unknown question IDs or out-of-range option numbers return `422`. Only strict booleans/option integers are accepted.
- **Response (`200`):** Updated study plan with server-calculated `levelTestResult`.

### `PATCH /api/study-plan/daily-task`
- **Role:** verified `student` | `admin`
- **Request:**
```json
{
  "done": true
}
```
- **Response (`200`):** Updated study plan (`todayTaskDone`, `streakDays`, `completedUnits`). `done` must be a JSON boolean.

### `PATCH /api/study-plan/target-exam-date`
- **Role:** verified `student` | `admin`
- **Request:**
```json
{
  "targetExamDate": "2028-03-01"
}
```
- **Validation:** Real calendar date in `YYYY-MM-DD` format, year 2024–2100.
- **Response (`200`):** Updated study plan.

---

## 4. Curriculum (Subject > Topic > Lesson > Quiz)

### `GET /api/curriculum`
- **Role:** verified `student` | `admin`
- **Storage:** Seeded into the MongoDB `curriculum_subjects` collection by `scripts/seed_curriculum.py`. Shared read-only content; response keeps the `order` field internal.
- **Response (`200`):**
```json
{
  "subjects": [
    {
      "id": "pakistan-affairs",
      "code": "CE-05",
      "title": "Pakistan Affairs",
      "topics": [
        {
          "id": "pa-constitutional",
          "title": "Constitutional Evolution & 1973 Constitution",
          "lessons": [
            {
              "id": "pa-lesson-1",
              "title": "From Objectives Resolution (1949) to the 1973 Constitution",
              "duration": "18 min read",
              "summary": "...",
              "keyPoints": ["..."],
              "quiz": [
                {
                  "id": "pa-q1",
                  "prompt": "...",
                  "options": ["..."],
                  "correctIndex": 2,
                  "explanation": "..."
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

---

## 5. Past Papers & Current Affairs

### `GET /api/past-papers?subject=All&year=All`
- **Role:** Public or `student` | `admin`
- **Response (`200`):**
```json
{
  "papers": [
    {
      "id": "pp-pa-2024",
      "subject": "Pakistan Affairs",
      "year": 2024,
      "paperCode": "CE-05",
      "title": "Pakistan Affairs — FPSC CSS Written Paper 2024",
      "pdfUrl": "https://storage.example.com/papers/pp-pa-2024.pdf"
    }
  ]
}
```

### `GET /api/current-affairs`
- **Role:** Public or `student` | `admin`
- **Response (`200`):**
```json
{
  "articles": [
    {
      "id": "ca-2026-1",
      "title": "Indus Basin Resilience & Climate Adaptation Financing",
      "source": "Dawn / Ministry of Climate Change Brief",
      "date": "2026-11-18",
      "category": "Climate & Water",
      "summary": "...",
      "keyAngles": ["..."],
      "mcqs": [
        {
          "id": "ca1-m1",
          "prompt": "...",
          "options": ["..."],
          "correctIndex": 0,
          "explanation": "..."
        }
      ]
    }
  ]
}
```

---

## 6. Mistake Notebook & Bookmarks

All endpoints here require a verified `student` or `admin` user. Data is stored per token `uid`; user A cannot read, update, or delete user B's entries. Unknown fields (including `uid`) return `422`.

### `GET /api/mistakes` | `POST /api/mistakes` | `DELETE /api/mistakes/:id`
- **Role:** verified `student` | `admin`
- **List (`GET`) Response (`200`):** `{ "mistakes": [{ "id": "...", "questionId": "pa-q1", "sourceLabel": "...", "prompt": "...", "chosenOption": "...", "correctOption": "...", "explanation": "...", "recordedAt": "..." }] }`, newest first.
- **`POST` Request:**
```json
{
  "questionId": "pa-q1",
  "sourceLabel": "Pakistan Affairs • Lesson 1",
  "prompt": "...",
  "chosenOption": "...",
  "correctOption": "...",
  "explanation": "..."
}
```
- `POST` upserts by `(uid, questionId)` and returns the updated `{ "mistakes": [...] }`. Limits: `questionId` 1–100 chars with no spaces, `sourceLabel` ≤ 200, `prompt` ≤ 1000, options ≤ 300 each, `explanation` ≤ 1200; max 500 entries per user.
- `DELETE` returns the updated `{ "mistakes": [...] }`; deleting another user's or a missing id returns `404 MISTAKE_NOT_FOUND`.

### `GET /api/bookmarks` | `POST /api/bookmarks` | `DELETE /api/bookmarks/:id`
- **Role:** verified `student` | `admin`
- **List (`GET`) Response (`200`):** `{ "bookmarks": [{ "id": "pa-lesson-1", "itemId": "pa-lesson-1", "type": "Lesson", "title": "...", "subtitle": "...", "savedAt": "..." }] }`. `id` equals `itemId` for frontend convenience.
- **`POST` Request:**
```json
{
  "itemId": "pa-lesson-1",
  "type": "Lesson",
  "title": "...",
  "subtitle": "..."
}
```
- `POST` toggles the item for the current user and returns `{ "bookmarked": true|false, "bookmarks": [...] }`. `type` must be `Lesson`, `Past Paper`, or `Current Affairs`; `itemId` ≤ 100 chars without spaces, `title` ≤ 200, `subtitle` ≤ 300; max 500 bookmarks per user.
- `DELETE /api/bookmarks/:id` (where `:id` is `itemId`) removes the current user's bookmark and returns `{ "bookmarks": [...] }`; missing or another user's id returns `404 BOOKMARK_NOT_FOUND`.

---

## 7. Tests, MPT (200 MCQs) & Grand Test

### `GET /api/tests/eligibility`
- **Role:** `student` | `admin`
- **Note:** Backend calculates days elapsed from `user.createdAt` (Mock Test unlocks after 7 days, then weekly; Grand Test unlocks after 90 days).
- **Response (`200`):**
```json
{
  "daysSinceJoined": 1,
  "mockTestUnlocked": false,
  "nextMockUnlockDate": "2026-12-17T08:00:00Z",
  "grandTestUnlocked": false,
  "grandTestUnlockDate": "2027-03-10T08:00:00Z"
}
```

### `GET /api/tests/mpt`
- **Role:** `student` | `admin` (Backend must verify eligibility!)
- **Response (`200`):**
```json
{
  "rules": {
    "totalQuestions": 200,
    "durationMinutes": 200,
    "passMark": 66,
    "marksPerCorrect": 1,
    "negativeMarking": 0,
    "sections": [
      { "id": "general-abilities", "name": "General Abilities", "count": 60 },
      { "id": "english", "name": "English", "count": 50 },
      { "id": "general-knowledge", "name": "General Knowledge", "count": 50 },
      { "id": "islamic-studies", "name": "Islamic Studies", "count": 20 },
      { "id": "urdu", "name": "Urdu", "count": 20 }
    ]
  },
  "questions": [
    {
      "id": "mpt-q-1",
      "number": 1,
      "sectionId": "general-abilities",
      "sectionName": "General Abilities",
      "isUrdu": false,
      "prompt": "...",
      "options": ["...", "...", "...", "..."]
    }
  ]
}
```
*(Note: Do not return `correctIndex` to the client during an active exam; score on the server in `POST /api/tests/mpt/submit`.)*

### `PUT /api/tests/mpt/autosave`
- **Role:** `student` | `admin`
- **Request:** `{ "answers": { "mpt-q-1": 2 }, "flaggedIds": ["mpt-q-4"], "secondsLeft": 11420 }`

### `POST /api/tests/mpt/submit`
- **Role:** `student` | `admin`
- **Request:** `{ "answers": { "mpt-q-1": 2 }, "autoSubmitted": false }`
- **Response (`200`):**
```json
{
  "totalScore": 74,
  "totalPossible": 200,
  "passMark": 66,
  "passed": true,
  "sections": [
    { "id": "general-abilities", "name": "General Abilities", "score": 28, "total": 60, "percent": 47 }
  ],
  "weakAreas": [
    { "id": "urdu", "name": "Urdu", "score": 6, "total": 20, "percent": 30 }
  ]
}
```

### `GET /api/tests/grand`
- **Role:** `student` | `admin` (Backend must verify the user has selected optional subjects totalling exactly 600 marks and that the 90-day Grand Test unlock has elapsed)
- **Composition:** Compulsory subjects plus the user's chosen optional subjects only. Question counts are allocated per subject using the server's configurable rules, giving extra weight to the user's recorded weak subjects (default weight `2` vs `1`, threshold `45%`).
- **Response (`200`):**
```json
{
  "rules": {
    "totalQuestions": 100,
    "durationMinutes": 180,
    "totalMarks": 100,
    "passMark": 40,
    "marksPerCorrect": 1,
    "negativeMarking": 0,
    "weakAreaThresholdPercent": 45,
    "weakSubjectWeight": 2,
    "normalSubjectWeight": 1,
    "sections": [
      { "id": "english-essay", "name": "English Essay", "count": 8, "kind": "compulsory" },
      { "id": "international-relations", "name": "International Relations", "count": 14, "kind": "optional" }
    ]
  },
  "questions": [
    {
      "id": "grand-q-1",
      "number": 1,
      "sectionId": "english-essay",
      "sectionName": "English Essay",
      "subjectKind": "compulsory",
      "isUrdu": false,
      "prompt": "...",
      "options": ["...", "...", "...", "..."]
    }
  ]
}
```

### `PUT /api/tests/grand/autosave`
- **Role:** `student` | `admin`
- **Request:** `{ "answers": { "grand-q-1": 2 }, "flaggedIds": [], "secondsLeft": 10020 }`

### `POST /api/tests/grand/submit`
- **Role:** `student` | `admin`
- **Request:** `{ "answers": { "grand-q-1": 2 }, "autoSubmitted": false }`
- **Response (`200`):** Same shape as MPT submit; `sections` and `weakAreas` are per subject and update the user's weak-subject profile.

---

## 8. Ask AI & Writing Feedback

### `POST /api/ai/ask`
- **Role:** `student` | `admin`
- **Request:** `{ "question": "How does the 18th Amendment affect NFC?" }`
- **Response (`200`):**
```json
{
  "id": "ai-msg-1",
  "answer": "...",
  "sources": ["Constitution of Pakistan (1973), Article 160"]
}
```

### `POST /api/ai/report`
- **Role:** `student` | `admin`
- **Request:** `{ "messageId": "ai-msg-1", "reason": "Incomplete article citation" }`
- **Response (`201`):** `{ "reported": true }`

### `POST /api/ai/writing-feedback`
- **Role:** `student` | `admin`
- **Request:** `{ "mode": "essay", "text": "..." }`
- **Response (`200`):**
```json
{
  "officialLabel": "Practice Feedback Only — Not an official FPSC score",
  "wordCount": 145,
  "indicativeBand": "Structured Draft",
  "strengths": ["..."],
  "improvements": ["..."]
}
```

---

## 9. Admin Endpoints (`admin` Role Required)

All admin endpoints must check the caller's server-assigned role on every request and return `403 Forbidden` for `student` or unauthenticated callers. The frontend mock enforces the same rule in `adminService` by reading the current session user before every admin action; the `/admin` route guard is only a UX convenience.

### `/api/admin/*` role guard
- Every admin endpoint verifies the Firebase ID token, requires a verified email, and checks the caller's MongoDB role. A `student` receives `403 FORBIDDEN`; an unverified account receives `403 EMAIL_NOT_VERIFIED`.
- `GET /api/admin/ping` is the current guard endpoint and returns `{ "status": "ok", "role": "admin" }` for admins.

### Mock storage (frontend only)
- Uploaded PDF metadata lives in `localStorage` under `css_rehbar_admin_pdfs_v1`.
- The actual PDF bytes live in IndexedDB database `css_rehbar_files`, object store `pdfs` (keyPath `id`), and are read back as a `Blob` for the viewer/download link. A metadata record whose bytes are missing shows an error in the viewer instead of a broken frame.
- MCQ records (`pending` | `approved` | `rejected`) live in `localStorage` under `css_rehbar_admin_mcqs_v1`.
- Only `approved` MCQs are exposed to students: they are merged into lesson quizzes, the MPT, and the Grand Test. Pending and rejected records are filtered out everywhere.

### `GET /api/admin/content`
- **Role:** `admin` **only**
- **Response (`200`):** `{ "pdfs": [...], "mcqs": [...] }` for the admin console.

### `POST /api/admin/past-papers`
- **Role:** `admin` **only** (backend must reject `student` with `403 Forbidden`)
- **Request:** `multipart/form-data` (`file`, `title`, `subject`, `year`)
- **Validation:** accept PDF only (`.pdf` filename and/or `application/pdf` MIME, reject other types with `400`/`415`), reject empty files and files larger than **5 MB** (`413`), and require a valid subject, 4-digit year, and non-empty title.
- **Storage:** the backend must persist the actual file bytes (object storage/Firebase Storage in production; IndexedDB in the frontend mock) and save metadata separately. If metadata saving fails, the stored blob must be cleaned up.
- **Response (`201`):** Created past paper metadata (including `source: "upload"`, `fileSize`, `fileName`, `subject`, `year`, and stored `pdfUrl`) so the paper appears in `GET /api/past-papers` under that subject and year.

### `GET /api/admin/mcqs/pending`
- **Role:** `admin` **only**
- **Response (`200`):** List of pending MCQs with `id`, `subject`, `year`, `prompt`, `options`, `correctIndex`, `status`.

### `POST /api/admin/mcqs`
- **Role:** `admin` **only**
- **Request:** `{ "subject": "...", "year": "2024", "prompt": "...", "options": ["A", "B", "C", "D"], "correctIndex": 0 }`
- **Validation:** valid subject and year, non-empty prompt, exactly four non-empty options, and `correctIndex` pointing at one of them. New records are always created with `status: "pending"` and must never be returned to students until approved.
- **Response (`201`):** Created pending MCQ record.

### `PATCH /api/admin/mcqs/:id`
- **Role:** `admin` **only**
- **Request:** `{ "decision": "approved" }` (`"approved"` | `"rejected"`)
- **Response (`200`):** Updated MCQ record. Approved questions become eligible for `GET /api/curriculum`, the MPT, and the Grand Test; rejected ones remain hidden from all student-facing endpoints.
