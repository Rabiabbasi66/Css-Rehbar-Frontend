# CSS Rehbar Backend API Specification

This document defines the backend contract for CSS Rehbar. Test attempts, scores, weak areas and history are server-owned; the client only renders public attempt data.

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
- **App Modes (`APP_MODE`):** `personal` (default) restricts every authenticated endpoint to emails listed in `ALLOWED_EMAILS` (comma-separated, case-insensitive). Other verified accounts receive `403 EMAIL_NOT_ALLOWED` and no MongoDB profile is created. `production` ignores `ALLOWED_EMAILS` and applies normal verified-email rules. See `docs/FREE_MODE.md` and `docs/PRODUCTION_SWITCH.md`.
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
- **Behavior:** Returns up to 4 real questions drawn from `admin_mcqs` with `status: "approved"` (oldest first). Correct answers are never sent; scoring happens on the server. When fewer than 4 approved MCQs exist the list is empty and onboarding skips the level check straight to the dashboard — the UI must not fall back to demo questions.
- **Response (`200`):** `{ "questions": [{ "id": "<mcq id>", "area": "<subject>", "prompt": "...", "options": ["..."] }] }`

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
- **Syllabus drafts and AI lessons:** Topics imported from the official FPSC syllabus carry a `syllabus-*` id prefix and a `lessonState` field (`ai_draft`, `not_found`, or `none`). Lessons merged from `study_notes` with `status: "ai_draft"` include `noteStatus`, `needsScholarReview`, `needsHumanReview`, `mayBeOutdated`, `freshnessNote` and a `sources` list (`title` + `year`); the UI must label them "AI draft - not human checked". `personal_only`-scoped notes are excluded when `APP_MODE=production`.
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
- **Role:** verified `student` | `admin` (401 unauthenticated, 403 unverified)
- **Behavior:** Returns uploaded past papers from MongoDB, newest first. `subject` and `year` default to `All`; a specific subject/year filters exactly (non-matching filters return an empty list).
- **Response (`200`):**
```json
{
  "papers": [
    {
      "id": "pp-0f2c...",
      "subject": "Pakistan Affairs",
      "year": 2024,
      "paperCode": "CE-05",
      "title": "Pakistan Affairs Paper 2024",
      "fileName": "pakistan-affairs-2024.pdf",
      "fileSize": 84213,
      "source": "upload",
      "uploadedAt": "2026-12-19T10:00:00Z",
      "pdfUrl": "/api/past-papers/pp-0f2c.../file"
    }
  ]
}
```
- `pdfUrl` is a backend-relative path; the frontend resolves it against `VITE_API_BASE_URL`. Storage keys and uploader IDs are never exposed.
- Each paper also carries `questionCount`: the number of questions extracted into `past_questions` for that paper (0 when none were parsed).

### `GET /api/past-papers/{paper_id}/file`
- **Role:** verified `student` | `admin` (401 unauthenticated, 403 unverified)
- **Query:** `download=true` returns the PDF as an attachment; default is inline for the viewer.
- **Response (`200`):** Raw PDF bytes with `Content-Type: application/pdf`, a sanitized `Content-Disposition` filename, `Cache-Control: private, max-age=300`, and `X-Content-Type-Options: nosniff`.
- **Errors:** `404 PAST_PAPER_NOT_FOUND` when metadata is missing, `404 PAST_PAPER_FILE_NOT_FOUND` when stored bytes are missing, `503 STORAGE_UNAVAILABLE` when the storage backend fails.

### `GET /api/past-papers/{paper_id}/questions`
- **Role:** verified `student` | `admin` (401 unauthenticated, 403 unverified)
- **Behavior:** Returns the paper metadata plus every question extracted from it, in paper order. FPSC publishes questions only — no answers exist, so `answerStatus` is `no_answer` (MCQ) or `not_applicable` (descriptive) and the UI must show "Answer not available yet" rather than inventing one.
- **Response (`200`):**
```json
{
  "paper": { "id": "pp-...", "title": "...", "subject": "...", "year": 2024 },
  "questions": [
    {
      "id": "pp-...#0001",
      "number": 1,
      "questionType": "descriptive",
      "section": "Section A",
      "marks": 10,
      "page": 1,
      "text": "Discuss ...",
      "options": [],
      "subparts": [],
      "answerStatus": "not_applicable",
      "topicTitle": "...",
      "tagStatus": "ai"
    }
  ]
}
```
- **Errors:** `404 PAST_PAPER_NOT_FOUND` when the paper does not exist.

### `GET /api/current-affairs`
- **Role:** verified `student` | `admin` (401 unauthenticated, 403 unverified)
- **Behavior:** Returns current-affairs items built only from real `study_notes` drafts for the Current Affairs subject whose citations include a publication year. Items without a dated official source are never returned; `personal_only`-scoped notes are excluded when `APP_MODE=production`. `mcqs` is always empty until a verified question pipeline exists — the UI must not invent practice questions.
- **Response (`200`):**
```json
{
  "articles": [
    {
      "id": "note-...",
      "title": "...",
      "source": "Economic Survey of Pakistan",
      "date": "2025",
      "category": "Current Affairs",
      "summary": "...",
      "keyAngles": ["..."],
      "mcqs": []
    }
  ]
}
```
- **Errors:** `503 DATABASE_UNAVAILABLE` when the database is unreachable; an empty `articles` list means no dated official sources exist yet.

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

## 7. Tests, MPT (200 MCQs) & Grand Test (Server-Side)

All endpoints in this section require a verified `student` or `admin` user and operate only on the token's own `uid`. Question selection, timing, autosave, scoring, unlock rules, weak areas and history are enforced on the server. Correct answers (`correctIndex`) and internal MCQ IDs (`mcqId`) are never returned in an active attempt, resume response, history, or submitted result.

### Server Settings (environment names only; no secrets)

| Setting | Default | Meaning |
|---|---|---|
| `MPT_PASS_MARK` | `66` | Official FPSC MPT qualifying mark (33% of 200) |
| `MPT_DURATION_MINUTES` | `200` | Official MPT duration |
| `MPT_MARKS_PER_CORRECT` | `1` | Marks added per correct MPT answer |
| `MPT_NEGATIVE_MARKING` | `0` | Marks subtracted per wrong MPT answer (FPSC rules do not mention negative marking) |
| `MPT_WEAK_AREA_THRESHOLD_PERCENT` | `45` | Sections below this percentage are saved as weak areas |
| `GRAND_TOTAL_QUESTIONS` | `100` | Grand Test question count |
| `GRAND_DURATION_MINUTES` | `180` | Grand Test duration |
| `GRAND_TOTAL_MARKS` | `100` | Grand Test total marks |
| `GRAND_PASS_MARK` | `40` | Grand Test pass mark |
| `GRAND_MARKS_PER_CORRECT` | `1` | Marks per correct Grand Test answer |
| `GRAND_NEGATIVE_MARKING` | `0` | Negative marking for Grand Test |
| `GRAND_WEAK_AREA_THRESHOLD_PERCENT` | `45` | Subject threshold for weak weighting |
| `GRAND_WEAK_SUBJECT_WEIGHT` | `2` | Extra weight for weak subjects |
| `GRAND_NORMAL_SUBJECT_WEIGHT` | `1` | Weight for normal subjects |
| `EXAM_MOCK_UNLOCK_DAYS` | `7` | Days after `user.createdAt` before first MPT |
| `EXAM_MOCK_INTERVAL_DAYS` | `7` | Days between MPT attempts |
| `EXAM_GRAND_UNLOCK_DAYS` | `90` | Days after `user.createdAt` before Grand Test |

Official FPSC MPT references used for defaults:
- MPT Rules (S.R.O. No. 1516(I)/2021 amending CSS CE Rules 2019): `https://www.fpsc.gov.pk/uploads/content/1785754052817_MPT_Rules.pdf` (page: `https://www.fpsc.gov.pk/MPTandMAIN?section=MPT%20Rules`)
- FPSC FAQ (Q18: at least 33% marks, 66 out of 200): `https://www.fpsc.gov.pk/api/information-desk/entries`
- CE-2027 MPT notice: `https://www.fpsc.gov.pk/uploads/content/1785753970885_MPT_CE-2027.pdf`

### `GET /api/tests/overview`
- **Role:** verified `student` | `admin`
- **Behavior:** Expires stale in-progress attempts, then returns server config, unlock rules, eligibility from `user.createdAt` and latest MPT `submittedAt`, active attempts, weak areas, and Grand Test subject selection status.
- **Response (`200`):**
```json
{
  "serverTime": "2026-12-19T09:00:00Z",
  "config": {
    "mpt": {
      "id": "mpt-200",
      "examType": "mpt",
      "title": "CSS MPT Full-Length Simulator",
      "totalQuestions": 200,
      "durationMinutes": 200,
      "totalMarks": 200,
      "passMark": 66,
      "marksPerCorrect": 1,
      "negativeMarking": 0,
      "weakAreaThresholdPercent": 45,
      "sections": [
        { "id": "general-abilities", "name": "General Abilities", "count": 60 },
        { "id": "english", "name": "English", "count": 50 },
        { "id": "general-knowledge", "name": "General Knowledge", "count": 50 },
        { "id": "islamic-studies", "name": "Islamic Studies", "count": 20 },
        { "id": "urdu", "name": "Urdu", "count": 20 }
      ]
    },
    "grand": {
      "id": "grand-test",
      "examType": "grand",
      "title": "CSS Grand Test — Compulsory & Optional",
      "unlockAfterDays": 90,
      "totalQuestions": 100,
      "durationMinutes": 180,
      "totalMarks": 100,
      "passMark": 40,
      "marksPerCorrect": 1,
      "negativeMarking": 0,
      "weakAreaThresholdPercent": 45,
      "weakSubjectWeight": 2,
      "normalSubjectWeight": 1
    }
  },
  "unlock": {
    "mockTestUnlockDays": 7,
    "mockTestIntervalDays": 7,
    "grandTestUnlockDays": 90
  },
  "eligibility": {
    "daysSinceJoined": 10,
    "mockTestUnlocked": false,
    "grandTestUnlocked": false,
    "mockLockReason": "cooldown",
    "grandLockReason": "signup",
    "mockDaysRemaining": 7,
    "grandDaysRemaining": 80,
    "nextMockUnlockDate": "2026-12-26T09:00:00Z",
    "mockCooldownUntil": "2026-12-26T09:00:00Z",
    "grandTestUnlockDate": "2027-03-19T09:00:00Z",
    "devOverrideEnabled": true,
    "devOverride": "auto"
  },
  "activeAttempts": {
    "mpt": {
      "id": "att-...",
      "examType": "mpt",
      "startedAt": "...",
      "expiresAt": "...",
      "lastSavedAt": "...",
      "answeredCount": 2,
      "currentIndex": 1
    },
    "grand": null
  },
  "weakAreas": {
    "sectionIds": ["general-abilities"],
    "subjectIds": [],
    "effectiveWeakSubjectIds": ["general-science-ability"]
  },
  "grandSelection": {
    "selectedOptionalIds": ["international-relations"],
    "valid": false,
    "marks": 200,
    "errors": ["Optional subjects must total exactly 600 marks (currently 200)."]
  }
}
```
- Lock reasons: `mockLockReason` is `null | "signup" | "cooldown" | "dev-locked"`; `grandLockReason` is `null | "signup" | "dev-locked"`.

### `PUT /api/tests/dev-override`
- **Role:** verified `student` | `admin`, **personal mode only** (`APP_MODE=personal`)
- **Request:** `{ "mode": "auto" | "force-locked" | "force-unlocked" }`
- **Response (`200`):** Updated overview object; saved on the server profile (`users.settings.devLockOverride`).
- **Errors:** `403 DEV_OVERRIDE_DISABLED` in production mode; `422 VALIDATION_ERROR` for an invalid mode.

### `POST /api/tests/attempts`
- **Role:** verified `student` | `admin`
- **Request:** `{ "examType": "mpt" }` or `{ "examType": "grand" }`
- **Behavior:** Starts a new server-generated attempt or resumes the user's active attempt for that exam type. Expired active attempts are auto-finalized with `autoSubmitted: true`. Question pools come only from approved MCQs, with no repeated questions. MPT uses 60 General Abilities / 50 English / 50 General Knowledge / 20 Islamic Studies / 20 Urdu. Grand Test uses the 6 compulsory subjects plus the selected optional subjects (exactly 600 marks), giving weak subjects extra weight.
- **Response (`200`):** `{ "attempt": { ... }, "resumed": true | false }` where an active attempt is:
```json
{
  "id": "att-...",
  "examType": "mpt",
  "status": "in_progress",
  "startedAt": "2026-12-19T09:00:00Z",
  "expiresAt": "2026-12-19T12:20:00Z",
  "serverTime": "2026-12-19T09:00:00Z",
  "durationMinutes": 200,
  "lastSavedAt": "2026-12-19T09:00:00Z",
  "answers": { "q-1": 0 },
  "flaggedIds": ["q-1"],
  "currentIndex": 1,
  "rules": { "...": "same shape as overview config plus exam sections" },
  "meta": {},
  "questions": [
    {
      "id": "q-1",
      "number": 1,
      "sectionId": "general-abilities",
      "sectionName": "General Abilities",
      "isUrdu": false,
      "prompt": "...",
      "options": ["A", "B", "C", "D"]
    }
  ]
}
```
- If the resumed attempt expired, returns `{ "attempt": <submitted attempt>, "resumed": false }`.
- **Errors:**
  - `403 EXAM_LOCKED` with `details: { examType, reason, unlockDate, daysRemaining }`
  - `409 GRAND_TEST_SUBJECTS_REQUIRED` with `details: { selectedOptionalIds, marks, errors }`
  - `409 INSUFFICIENT_APPROVED_QUESTIONS` with `details: { examType, shortages: [{ sectionId, sectionName, required, available }] }`; message states questions are never repeated to fill a paper.
  - `409 GRAND_TEST_CONFIG_INVALID` if the configured Grand Test question count cannot cover the subjects.

### `GET /api/tests/attempts/{attempt_id}`
- **Role:** verified owner only
- **Behavior:** Returns `{ "attempt": <active attempt JSON> }` while in progress; returns `{ "attempt": <submitted attempt> }` if already submitted or expired. Another user's or unknown ID returns `404 ATTEMPT_NOT_FOUND`.

### `PATCH /api/tests/attempts/{attempt_id}`
- **Role:** verified owner only
- **Request:** `{ "answers": { "q-1": 0 }, "flaggedIds": ["q-1"], "currentIndex": 1 }` (all fields required; unknown fields rejected).
- **Validation:** question IDs must belong to the attempt; option numbers must be in range; flags must be known IDs; index must be within range. Invalid progress returns `422 INVALID_ATTEMPT_PROGRESS`.
- **Response (`200`):** `{ "attempt": <progress JSON> }` with `id`, `examType`, `status: "in_progress"`, `startedAt`, `expiresAt`, `serverTime`, `durationMinutes`, `lastSavedAt`, `answers`, `flaggedIds`, `currentIndex`. If the attempt just expired or was already submitted, returns the submitted attempt instead.

### `POST /api/tests/attempts/{attempt_id}/submit`
- **Role:** verified owner only
- **Request:** optional `{ "answers": { ... }, "flaggedIds": [...], "currentIndex": 1 }`; when omitted, the server uses the last autosaved progress. Late/invalid answers after expiry are ignored and the attempt is auto-finalized.
- **Behavior:** Idempotent; calling submit again returns the same submitted result.
- **Response (`200`):**
```json
{
  "attempt": {
    "id": "att-...",
    "examType": "mpt",
    "status": "submitted",
    "startedAt": "2026-12-19T09:00:00Z",
    "submittedAt": "2026-12-19T09:40:00Z",
    "autoSubmitted": false,
    "totalQuestions": 200,
    "durationMinutes": 200,
    "rules": { "...": "exam rules including sections" },
    "meta": {},
    "result": {
      "totalScore": 1,
      "totalPossible": 200,
      "passMark": 66,
      "passed": false,
      "totalAttempted": 2,
      "totalCorrect": 1,
      "totalWrong": 1,
      "autoSubmitted": false,
      "sections": [
        {
          "id": "general-abilities",
          "name": "General Abilities",
          "total": 60,
          "attempted": 2,
          "correct": 1,
          "wrong": 1,
          "score": 1,
          "percent": 2
        }
      ],
      "weakAreas": [
        {
          "id": "general-abilities",
          "name": "General Abilities",
          "total": 60,
          "attempted": 2,
          "correct": 1,
          "wrong": 1,
          "score": 1,
          "percent": 2
        }
      ]
    }
  }
}
```
- `score = max(0, correct * marksPerCorrect - wrong * negativeMarking)` per section and overall. Weak areas are sections/subjects below the configured threshold and are saved per user (`weak_areas` collection). Submitted payloads never include the question list or correct answers.
- **Errors:** `404 ATTEMPT_NOT_FOUND`, `422 INVALID_ATTEMPT_PROGRESS`, `503 DATABASE_UNAVAILABLE`.

### `GET /api/tests/history`
- **Role:** verified `student` | `admin` (own attempts only)
- **Response (`200`):** `{ "attempts": [ <submitted attempt>, ... ] }`, newest first, up to 30 attempts. Each item includes section scores and weak areas; no active questions or `correctIndex`.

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

All admin endpoints verify the Firebase ID token, require a verified email, and check the caller's MongoDB role on every request. A `student` receives `403 FORBIDDEN`; an unverified account receives `403 EMAIL_NOT_VERIFIED`. The `/admin` route guard is only a UX convenience.

### `/api/admin/*` role guard
- `GET /api/admin/ping` returns `{ "status": "ok", "role": "admin" }` for admins.

### Storage and content behavior
- **Replaceable file storage:** `backend/app/services/file_storage.py` defines `FileStorage` (`save` / `read` / `delete`). `STORAGE_BACKEND=mongodb` is the default and stores PDF bytes in MongoDB collection `past_paper_files` as BSON `Binary` under key `{paperId}.pdf`; metadata lives separately in collection `past_papers`. `STORAGE_BACKEND=local` writes under `backend/storage/` for local development only and must not be used on Vercel (ephemeral filesystem).
- **Upload validation:** filename must end in `.pdf`; MIME must be `application/pdf`, `application/octet-stream`, or empty; title, subject, and 4-digit year are validated; empty files are rejected (`400 EMPTY_FILE`); files over `MAX_PDF_BYTES` (default 5 MB) are rejected (`413 PAYLOAD_TOO_LARGE`); bytes must start with `%PDF` (`400 INVALID_PDF`). Unsupported file types return `415 UNSUPPORTED_FILE_TYPE`. If metadata saving fails after bytes are stored, the stored blob is deleted.
- **Body and rate limits:** upload requests allow `MAX_PDF_BYTES + 64 KB` multipart overhead; all other write bodies are capped at 64 KB (`413 PAYLOAD_TOO_LARGE`). Rate limits are applied per client IP (`RATE_LIMIT_DEFAULT=120/minute`, `RATE_LIMIT_WRITE=60/minute`, `RATE_LIMIT_ADMIN_UPLOAD=20/hour`) and return `429 RATE_LIMITED` with `Retry-After`; CORS headers are present on these responses.
- **Approved MCQs only:** `pending` and `rejected` MCQs are filtered out of every student-facing response. Approved MCQs are merged server-side into `GET /api/curriculum` under an `approved-topic-*` topic, and are the only question source for server-built MPT and Grand Test attempts (`POST /api/tests/attempts`). There is no public endpoint that exposes pending MCQs or answers before submission.

### `GET /api/admin/content`
- **Role:** `admin` **only**
- **Response (`200`):** `{ "pdfs": [...], "mcqs": [...] }` with all uploaded PDF metadata and all MCQ records for the review console.

### `POST /api/admin/past-papers`
- **Role:** `admin` **only**, rate-limited by `RATE_LIMIT_ADMIN_UPLOAD`
- **Request:** `multipart/form-data` (`file`, `title`, `subject`, `year`)
- **Validation:** see upload validation above (PDF only, non-empty, max **5 MB**, valid subject/year/title).
- **Storage:** bytes are persisted through the `FileStorage` interface (MongoDB by default) and metadata separately in `past_papers`. If metadata saving fails, the stored blob is cleaned up.
- **Response (`201`):** Created past paper metadata (including `source: "upload"`, `fileSize`, `fileName`, `subject`, `year`, `uploadedAt`, and backend-relative `pdfUrl`) so the paper appears in `GET /api/past-papers` under that subject and year.

### `GET /api/admin/mcqs/pending`
- **Role:** `admin` **only**
- **Response (`200`):** `{ "mcqs": [...] }` — pending MCQs with `id`, `subject`, `year`, `prompt`, `options`, `correctIndex`, `status`.

### `POST /api/admin/mcqs`
- **Role:** `admin` **only**
- **Request:** `{ "subject": "...", "year": "2024", "prompt": "...", "options": ["A", "B", "C", "D"], "correctIndex": 0 }` (unknown fields rejected with `422`)
- **Validation:** canonical subject from the catalog, 4-digit year 2000–2100, non-empty prompt (max 1000 chars), exactly four non-empty unique options (max 500 chars each), and integer `correctIndex` 0–3. New records are always created with `status: "pending"` and are never returned to students until approved.
- **Response (`201`):** Created pending MCQ record.

### `PATCH /api/admin/mcqs/:id`
- **Role:** `admin` **only**
- **Request:** `{ "decision": "approved" }` (`"approved"` | `"rejected"`)
- **Response (`200`):** Updated MCQ record. Approved questions appear in `GET /api/curriculum` and become eligible for server-built MPT and Grand Test papers; rejected ones remain hidden from all student-facing endpoints and test attempts. Unknown IDs return `404 MCQ_NOT_FOUND`; invalid decisions return `422 VALIDATION_ERROR`.
