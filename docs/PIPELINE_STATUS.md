# Phase 3 Pipeline Status

Past-paper content pipeline: **download → extract text → split questions →
import to `past_questions` → tag topics → reports**.
Syllabus foundation: **official FPSC syllabus PDF → `syllabus_topics`
collection → draft topics in the curriculum → code tagger + batched AI
tagging**.

- Raw PDFs live in `data/past_papers/raw/` and `data/syllabus/raw/`
  (gitignored, re-downloadable).
- Excluded from question splitting for now: Arabic, Balochi, Pashto,
  Persian, Punjabi, Sindhi, Urdu Literature ("unsupported by parser").
- Syllabus topics come **only** from the official FPSC syllabus PDF —
  nothing is invented. Balochi, Punjabi and Urdu Literature have no
  extractable text layer in that PDF, so they stay "not found".
- Past-paper MCQs are stored with `answerStatus: "no_answer"` — they can
  never enter a mock or Grand test.
- AI tagging uses the Gemini free tier: **20 questions per API call**,
  compulsory subjects first, daily cap, pause between calls, response
  cache. Run `--dry-run` first to see batches and days needed.

Commands are listed in `docs/HANDOFF.md` and each script's `--help`.

## How to run (on your computer, from `D:\CSS Rehbar`)

File-based jobs (no database needed):

```bash
# 1. Download any missing PDFs from fpsc.gov.pk (skips existing)
backend/.venv/Scripts/python.exe backend/scripts/download_past_papers.py

# 2. Extract text from every PDF -> data/past_papers/text/
backend/.venv/Scripts/python.exe backend/scripts/extract_past_paper_text.py

# 3. Split questions -> data/past_papers/parsed/*.json
backend/.venv/Scripts/python.exe backend/scripts/parse_past_papers.py

# 3b. Syllabus: download official PDF (one file, pause, skip existing)
backend/.venv/Scripts/python.exe backend/scripts/download_syllabus.py

# 3c. Syllabus: extract official topics -> data/syllabus/parsed/
backend/.venv/Scripts/python.exe backend/scripts/extract_syllabus.py
```

Database jobs (use `backend/.env` credentials; safe to re-run):

```bash
# 4. Import syllabus topics (draft) — feeds curriculum + tagger
backend/.venv/Scripts/python.exe backend/scripts/import_syllabus.py --dry-run
backend/.venv/Scripts/python.exe backend/scripts/import_syllabus.py

# 5. Import questions into MongoDB (dry-run first). Re-run after any
#    parser change — it preserves existing topic tags.
backend/.venv/Scripts/python.exe backend/scripts/import_past_questions.py --dry-run
backend/.venv/Scripts/python.exe backend/scripts/import_past_questions.py

# 6. Verify the stored PDFs (count, bytes, 3 download tests)
backend/.venv/Scripts/python.exe backend/scripts/verify_past_paper_storage.py --sample 3

# 7. Tag topics: syllabus code rules first, then AI batches of 20.
#    A failed/invalid batch reply is retried once, then marked failed.
#    Questions matching two syllabus topics almost equally are marked
#    "ambiguous" and go to the AI queue instead of keeping a code tag.
#    ALWAYS dry-run before --ai.
backend/.venv/Scripts/python.exe backend/scripts/tag_past_questions.py --dry-run
backend/.venv/Scripts/python.exe backend/scripts/tag_past_questions.py --ai
```

Reports (work offline from the parsed cache, or `--source db`):

```bash
backend/.venv/Scripts/python.exe backend/scripts/past_paper_reports.py --sample --counts --coverage
backend/.venv/Scripts/python.exe backend/scripts/past_paper_reports.py --frequency --source db

# Code-tagger quality check: per-subject counts + 10 random tagged
# questions per subject for manual review -> data/past_papers/reports/tag_quality.md
backend/.venv/Scripts/python.exe backend/scripts/tag_quality_report.py

# Read-only diagnostic: subject values on past_questions vs syllabus_topics
# (use when tag --dry-run shows blank subjects or 0 code-tagged)
backend/.venv/Scripts/python.exe backend/scripts/check_question_subjects.py --sample 5
```

Study-notes source library (`data/sources/`, gitignored):

```bash
# Build/refresh the allowed-source library (polite fetch: robots.txt,
# one request at a time, pause between requests; curl fallback for
# hosts that fail Python TLS). Records decision + licence per source.
backend/.venv/Scripts/python.exe backend/scripts/build_source_library.py

# Draft AI study lessons per syllabus topic from USABLE sources only
# (production_ok always; personal_only only while APP_MODE=personal).
# Dry-run first — shows how many Gemini calls are needed. The daily cap
# is SHARED with question tagging and tagging has priority: while the
# AI-tagging backlog needs the day's calls, lesson drafting stops.
backend/.venv/Scripts/python.exe backend/scripts/draft_study_lessons.py --dry-run
backend/.venv/Scripts/python.exe backend/scripts/draft_study_lessons.py --subject "Pakistan Affairs"
# Redraft specific topics only (--topic-id always re-drafts, repeatable):
backend/.venv/Scripts/python.exe backend/scripts/draft_study_lessons.py --topic-id <syllabus_topic_id>

# Gap-fill: add Wikipedia/Wikibooks (CC BY-SA -> personal_only) for
# compulsory-subject topics with no usable source
backend/.venv/Scripts/python.exe backend/scripts/add_wiki_sources.py --dry-run
backend/.venv/Scripts/python.exe backend/scripts/add_wiki_sources.py

# Coverage report for the six compulsory subjects (--before-wiki compares)
backend/.venv/Scripts/python.exe backend/scripts/source_coverage_report.py --before-wiki
backend/.venv/Scripts/python.exe backend/scripts/source_coverage_report.py

# Manual-check report: random ai_draft lessons + cited source passages
backend/.venv/Scripts/python.exe backend/scripts/lesson_sample_report.py --subject "Pakistan Affairs" --count 10

# Production prep: list/remove all personal_only sources/notes/embeddings
backend/.venv/Scripts/python.exe backend/scripts/purge_personal_only.py --list
backend/.venv/Scripts/python.exe backend/scripts/purge_personal_only.py --apply

# Part B: version + coverage tables (syllabus schemes incl. archive.org
# captures, and subject x year x tier past-paper coverage)
backend/.venv/Scripts/python.exe backend/scripts/pipeline_tables.py

# Part B4: csspastpapers.pk INVENTORY ONLY — reads public HTML pages and
# writes a manual-fetch list. Downloads NO PDFs (terms do not grant
# automated download). See data/sources/reports/csspastpapers_pk_manual_fetch.md
backend/.venv/Scripts/python.exe backend/scripts/csspastpapers_inventory.py

# Depth audit: prints matched source passages for random topics so
# keyword-only hits can be downgraded by hand (DEPTH_OVERRIDES in
# source_coverage_report.py records each manual decision)
backend/.venv/Scripts/python.exe backend/scripts/depth_audit_report.py --subject "General Science & Ability" --count 10

# OCR pass for scanned FPSC PDFs with no text layer (needs Tesseract;
# Urdu traineddata lives in data/tessdata/)
backend/.venv/Scripts/python.exe backend/scripts/ocr_source_pdfs.py

# OpenStax full-text fetch: the library only saved each book's chapter-1
# page (~5 KB). This crawls every TOC page politely (robots + pause,
# resumable via raw/<id>-full.done.json) and repoints savedAs to
# <id>-full.txt. ~150-500 pages/book — run per book first:
backend/.venv/Scripts/python.exe backend/scripts/fetch_openstax_full.py --dry-run
backend/.venv/Scripts/python.exe backend/scripts/fetch_openstax_full.py --book openstax-biology --apply
backend/.venv/Scripts/python.exe backend/scripts/fetch_openstax_full.py --apply

# MPT (MCQ Preliminary Test) draft syllabus topics — 5 sections,
# status=draft, category=mpt; idempotent upsert by _id
backend/.venv/Scripts/python.exe backend/scripts/import_mpt_syllabus.py

# RAG pipeline (see docs/RAG_INDEX.md for the Atlas index definition):
# 1) build rag_chunks (dry-run default, --apply writes; nav/short/dupe
#    chunks dropped, Urdu-OCR held until source gets "ocrReviewed": true)
backend/.venv/Scripts/python.exe backend/scripts/build_rag_chunks.py
backend/.venv/Scripts/python.exe backend/scripts/build_rag_chunks.py --apply
# 2) embedding job — dry-run first, then --apply (resumable, hash cache,
#    daily cap G/EMBEDDING_DAILY_CAP, stops if DB would pass 250 MB)
backend/.venv/Scripts/python.exe backend/scripts/embed_rag_chunks.py
backend/.venv/Scripts/python.exe backend/scripts/embed_rag_chunks.py --apply
# 3) eval — refuses to run until rag_chunks_vector index exists
backend/.venv/Scripts/python.exe backend/scripts/rag_eval.py --check-index
backend/.venv/Scripts/python.exe backend/scripts/rag_eval.py --dry-run
backend/.venv/Scripts/python.exe backend/scripts/rag_eval.py
# retrieval API: GET /api/rag/search (verified users; lessons excluded
# by default, personal_only never returned in production mode)
```

- Sources: official only (FPSC, Constitution of Pakistan, PID/ministries,
  UN, World Bank) + openly licensed books. CC BY-SA / CC BY-NC / NC-SA
  are recorded as `restricted` and never used for drafts. Prep sites,
  Scribd, LibGen, login-walled pages are `skipped`. No free source →
  `not_found`, nothing is invented.
- Islamic subjects are flagged `needsScholarReview`; lessons land in the
  `study_notes` collection as `ai_draft` and merge into the curriculum
  read-time. This script never writes to `past_questions`.
- Lesson drafting has its own daily call counter (`ai-lesson-drafting`
  in `pipeline_state`), separate from question tagging.
- 2026-12-21 audit: 17 library records were flagged `incompleteText`
  (landing/index/first-chapter stubs — OpenStax ch.1 pages,
  pk-constitution-na nav page, MedlinePlus section indexes,
  plainlanguage.gov, EPA topics, pid-releases). `pick_sources` and
  `build_rag_chunks` skip them until `fetch_openstax_full.py --apply`
  (or a better source) replaces `savedAs`. Pakistan Affairs has only 2
  complete allowed sources left (FPSC syllabus + Constitution), so most
  PA content topics will honestly stay `not_found` until real sources
  are added.
- 2026-12-21 lesson audit fixes: multi-paper sources (the FPSC syllabus
  PDF) are now scoped to the topic's own `PAPER:` section so another
  subject's text cannot leak into a lesson; every citation stores the
  source `year`; time-sensitive topics whose newest cited source is
  >2 years old get `mayBeOutdated` + "may be outdated - verify with a
  recent source"; lessons have fixed sections (introduction, background,
  keyPoints, causesOrDevelopments, impact, examAngle) and unsupported
  sections say "not covered in our sources".
- Part B additions: pre-2016 FPSC syllabi/rules/results come from
  web.archive.org captures (CDX-verified, timestamps stored per record);
  csspastpapers.pk was terms-checked and NOT downloaded (no licence for
  automated copying) — `csspastpapers_inventory.py` lists 387
  subject-year paper pages for manual fetch; Islamic subjects need a
  human scholar (`docs/ISLAMIC_STUDIES_SCHOLAR_BRIEF.md`).
- 2026-12-21 Phase B (PA sources): 17 new official sources added —
  Finance Division Economic Survey 2025-26 chapters (overview, fiscal,
  trade, energy, population, education), IMF Pakistan Article IV 2024,
  National Security Policy 2022-2026, NISP 2014/2018, NACTA Act 2013,
  PVE Policy 2024, PBS Census-2017 tables, MOFA foreign-policy + Kashmir
  pages, UN Secretary-General Afghanistan report (2026), SCO Charter
  (UN Treaty Series). All `production_ok`. `pa-nisp-2018` PDF exceeded
  the 8 MB fetch cap; full 20 MB PDF was fetched once manually and text
  extracted (76 pages). `pk-fpsc-syllabus` is now flagged
  `noLessonExcerpts` — it is a topic list/bibliography, not lesson
  content, and was self-matching every topic's keywords. `un-pakistan`
  and `worldbank-pakistan` gained `extraSubjects: ["Pakistan Affairs"]`
  (verified coverage: WB economy/energy/poverty; UN climate/security/
  poverty passages). `MAX_SOURCES_PER_TOPIC` raised 3 → 4. All 18 PA
  `not_found` topics now have ≥3 candidate sources; coverage quality
  varies (NISP/NSP/IMF strongest for security topics; PES/IMF for
  economy; MOFA for Kashmir/foreign policy). SAARC/ECO charters and a
  dedicated nuclear-program source were NOT found in free official
  form — those topics rely on NSP/NISP coverage. rag_chunks rebuilt:
  10,923 chunks (source 6,311; lesson 59); ~9k pending embedding.
- 2026-12-21 Phase B part 2 (compulsory subjects): 9 new sources —
  Islamic Studies got public-domain primary texts (Sale's Koran #7440,
  Sacred Books of the East #12894, Rhys Davids' Buddhism 1896, Muir's
  Annals of the Early Caliphate #72386, KJV Bible #10 — KJV and Koran
  saved FULL length, not the usual 400 KB cap, so NT/deen are complete);
  English Literature got Hardy's *Far from the Madding Crowd* (#107)
  and Wordsworth's Poetical Works vol.1 (#10219); GSA got Wikibooks
  Nutrition (CC BY-SA → personal_only) after nutrition.gov proved a
  JS-only stub (`incompleteText`). `fpsc-islamic-syllabus` flagged
  `noLessonExcerpts` (same syllabus-self-match problem as the FPSC
  syllabus). `SUBJECT_ALIASES` maps MPT English/General
  Abilities/General Knowledge/Islamic Studies onto the matching CSS
  subjects' sources (MPT Urdu has none). `EXTRA_SUBJECT_OVERRIDES`
  feeds the dated official PA documents (PES chapters, IMF, UN
  Afghanistan report) into Current Affairs. Coverage check: every
  compulsory-subject topic now has ≥1 candidate source except MPT Urdu;
  English Lit Essays/Short Stories/Literary Theory and several Islamic
  topics still lack *topical* sources (see scholar brief) — Gemini will
  honestly return not_found where excerpts don't cover. Chunks rebuilt:
  25,947 (source 21,335 — the full Bible/Koran/books roughly doubled
  it; embedding now ~24 days at 900/day free tier). OpenStax full-text
  fetch running for biology/astronomy/precalculus/statistics.
- 2026-12-21 embedding priority & storage safety: the five religious
  texts (Sale Koran, SBE, Rhys Davids, Muir Annals, KJV Bible) are now
  `useScope=blocked` via `BLOCKED_SOURCE_IDS` — Islamic Studies content
  must come from scholar-verified sources only. Their 13,848 chunks
  were deleted from `rag_chunks` (none were embedded yet); total is
  now 12,099 chunks, ~10,249 pending. `embed_rag_chunks.py` gained
  priority ordering — (a) past_question, (b) sources for compulsory +
  MPT subjects, (c) other-subject sources, (d) everything else — plus
  `--kind`/`--subject` filters, and never embeds `blocked` scope or
  `BLOCKED_SOURCE_IDS` sources. Size check: full embedding projects to
  ~124 MB total DB (24% of the 512 MB M0 limit — well under 70%);
  M0 allows max 3 search indexes (we use 1), vectors ≤8192 dims (768
  ok). Daily cap stays 900 texts/day. Largest sources by chunk count:
  lit-gutenberg-hardy 654, gsa-gutenberg-mill-logic 652,
  precis-gutenberg-king-english 613, precis-gutenberg-wood 611,
  gutenberg-shakespeare 529, pk-constitution 529, pa-imf-2024 516.
  Low-value candidates (NOT deleted, listed for owner decision):
  fpsc-archive-syllabus-* (~600 chunks of superseded syllabi),
  fpsc-islamic-syllabus (203 chunks — syllabus outline, not content).
- 2026-12-22 Atlas/Mongo resilience: the old 5-second Mongo timeouts were
  hardcoded kwargs in `app/db.py` (they override URI options). They are now
  settings/env vars — `MONGODB_SERVER_SELECTION_TIMEOUT_MS` and
  `MONGODB_CONNECT_TIMEOUT_MS` default 20000, `MONGODB_SOCKET_TIMEOUT_MS`
  defaults 60000. SRV DNS uses ordered nameservers: `MONGODB_DNS_SERVERS`,
  then the system resolver, then `MONGODB_DNS_FALLBACK_SERVERS`
  (default `1.1.1.1,1.0.0.1`). `embed_rag_chunks.py` reads `rag_chunks` in
  100-document cursor batches with a slim projection; `backup_data.py`
  exports per collection in 100-document batches with transient retries and
  only renames a hidden temp folder to the final backup name after the
  manifest is complete. Gemini/Mongo transient errors (RemoteDisconnected,
  timeouts, DNS) retry with backoff in embed/tag/draft jobs without spending
  the daily AI quota or marking items permanently failed; CLI network/DNS
  failures print one concise line instead of a traceback.

- 2026-12-27 Phase D2 (UI connected to real data):
  - Past Papers: `GET /api/past-papers` now returns `questionCount` per
    paper and a new `GET /api/past-papers/{id}/questions` endpoint lists
    the extracted questions in paper order. The UI shows a "Questions"
    panel per paper; every question shows "Answer not available yet"
    because FPSC papers have no answer key — nothing is invented.
    The reported "resource not found" 404 was the app's generic handler
    for an unmatched path: every frontend path matches a committed
    route, so the cause was a stale backend process (the past-papers
    API was added after the frontend started calling it) — restart the
    backend and the page works; E2E now covers list, PDF open and the
    questions panel.
  - Subjects & Lessons: `GET /api/curriculum` syllabus-draft topics now
    carry `lessonState` (`ai_draft` / `not_found` / `none`) and merged
    AI lessons carry `noteStatus`, `needsScholarReview`,
    `needsHumanReview`, `mayBeOutdated`, `freshnessNote` and a `sources`
    list with years. The UI labels them "AI draft - not human checked",
    "Needs scholar review" and "May be outdated", lists sources, and
    shows "No lesson yet - sources missing" for topics without a lesson.
    `personal_only` notes are excluded when `APP_MODE=production`.
  - Current Affairs: new `GET /api/current-affairs` returns only
    `study_notes` ai_drafts for the Current Affairs subject that cite at
    least one dated official source; `personal_only` notes are hidden in
    production. `mcqs` is always empty until the verified question
    pipeline exists. Demo articles (invented "Dawn" sources) removed
    from the frontend; empty state says "Current affairs are not
    available yet".
  - Baseline level check: the 4 hardcoded demo questions are gone. The
    check now uses up to 4 real `admin_mcqs` with `status: "approved"`;
    with fewer than 4 approved MCQs the check is skipped and onboarding
    goes straight to the dashboard. No demo fallback.
  - Tests page: already server-driven — unlock rules (7 days, weekly,
    90 days) come from `GET /api/tests/overview` and a question shortage
    returns `409 INSUFFICIENT_APPROVED_QUESTIONS` with per-section
    counts shown in the runner. No demo questions exist.
  - Ask AI: the sample knowledge-base answers and sample writing
    feedback are removed. The chat tab now calls the real
    `GET /api/rag/search` and shows the actual retrieved source
    passages with citations (generated answers arrive in Phase I);
    Essay & Precise practice shows "not available yet" instead of
    fake feedback. `aiSampleService.js` deleted.

  Screen status (real data / demo / empty):

  | Screen | Status |
  | --- | --- |
  | Login / Register / Verify email | real (Firebase Auth) |
  | Study Dashboard | real (study plan from MongoDB) |
  | Subjects & Lessons (curriculum) | real syllabus topics + AI-draft lessons with labels; topics without sources show "not found" |
  | Past Papers | real (229 imported papers, PDFs via FileStorage, extracted questions; answers "not available yet") |
  | Current Affairs | real endpoint; empty until dated official sources exist — no demo data |
  | Baseline level check | real approved MCQs only; hidden when fewer than 4 exist |
  | Tests (MPT / Grand / Mock) | real server-built attempts; "No test questions available yet" shortage state until approved MCQs exist |
  | Ask AI | real RAG source search with citations; generated answers and writing feedback "not available yet" (Phase I) |
  | Mistake Notebook / Bookmarks | real per-user data |
  | Admin Console | real (uploads, MCQ approval) |
  | Profile / Account | real (Firebase + server profile) |

- 2026-12-27 Phase E readiness check (agent side done earlier in
  Phase D): `rag_eval_questions.py` holds 150 questions — 30 each for
  Pakistan Affairs, General Science & Ability, English Precis &
  Composition, Current Affairs and Islamic Studies / Ethics — every
  `expected` source id verified present in `library.jsonl` and its
  chunk `subject` matches the eval subject filter (18 distinct
  sources). `rag_eval.py` reports hit@1/hit@5 per subject and refuses
  to run until the `rag_chunks_vector` Atlas index exists. Owner steps
  once embedding finishes: create the index (docs/RAG_INDEX.md), then
  `--check-index`, `--dry-run`, and the real run; send the JSON output
  back for the per-subject report. No tuning before owner approval.

<!-- PIPELINE-STATUS:START -->

## Auto-updated job status

| Job | Status | Progress | Updated |
| --- | --- | --- | --- |
| `add-wiki-sources` | done | added=1 notFound=0 uncoveredBefore=1 | 2026-12-20T08:37:08 |
| `build-source-library` | done | 79 sources in library; {'allowed': 1} | 2026-12-21T10:46:12 |
| `draft-study-lessons` | done | drafted=3 notFound=3 noSource=0 failed=5 | 2026-12-22T14:11:53 |
| `extract-past-paper-text` | done | 229 extracted, 0 skipped, 0 OCR, 0 failed, 0 poor | 2026-12-19T15:55:11 |
| `extract-syllabus` | done | 555 topics, 48/51 subjects covered | 2026-12-19T16:39:55 |
| `fetch-openstax-full` | done | books=1 pages=495 fetched=495 | 2026-12-21T11:20:07 |
| `import-past-questions` | done | 1 questions from 1 papers, 0 failed | 2026-12-27T15:54:43 |
| `import-syllabus` | done | 555 topics imported; 3 subjects not found | 2026-12-19T17:55:12 |
| `parse-past-papers` | done | 229 parsed, 0 skipped, 29 flagged | 2026-12-19T16:03:49 |
| `tag-past-questions` | done | code=1 cache=0 ai=0 failed=0 pending=1 | 2026-12-27T15:54:43 |
| `tag-past-questions-pending` | running | 1/1 deterministic tags applied | 2026-12-27T15:54:42 |
| `tag-quality-report` | done | code=2377 ambiguous=609 unmatched=1249 -> tag_quality.md | 2026-12-19T18:06:21 |

<!-- PIPELINE-STATUS:END -->
