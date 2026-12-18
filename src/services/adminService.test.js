import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLES } from './authService';

const authState = vi.hoisted(() => ({ currentUser: null }));
vi.mock('./authService', () => ({
  ROLES: { STUDENT: 'student', ADMIN: 'admin' },
  getCurrentSessionUser: () => authState.currentUser,
  getAuthToken: vi.fn(async () => 'test-token'),
}));
import {
  ADMIN_MCQ_TO_GRAND_SUBJECT,
  ADMIN_MCQ_TO_MPT_SECTION,
  ADMIN_SUBJECTS,
  MAX_PDF_BYTES,
  createPendingMcq,
  getAdminData,
  getApprovedMcqs,
  getUploadedPastPapers,
  reviewPendingMcq,
  uploadPastPaperPdf,
  validatePdfFile,
} from './adminService';
import { clearPdfFiles, getPdfFile } from './pdfFileStore';
import { STORAGE_KEYS } from '../config/storageKeys';
import { buildSampleMptQuestions, clearExamProgress } from './testService';
import { buildGrandTestExam } from './grandTestService';
import {
  getCurriculum,
  getPastPapers,
  mergeApprovedMcqsIntoCurriculum,
} from './studyLibraryService';
import { CURRICULUM_FIXTURE, makeCurriculumFetch } from '../test/curriculumFixture';

const ADMIN_USER = {
  uid: 'dev-demo-admin',
  name: 'Demo Admin',
  email: 'admin@cssrehbar.dev',
  role: ROLES.ADMIN,
  emailVerified: true,
  provider: 'password',
  createdAt: new Date().toISOString(),
};

const STUDENT_USER = {
  uid: 'student-1',
  name: 'Student',
  email: 'student@example.com',
  role: ROLES.STUDENT,
  emailVerified: true,
  provider: 'password',
  createdAt: new Date().toISOString(),
};

const VALID_MCQ = {
  subject: 'Pakistan Affairs',
  year: '2024',
  prompt: 'Which body resolves disputes between provinces over water shares?',
  options: ['IRSA', 'NEPRA', 'OGRA', 'PSO'],
  correctIndex: 0,
};

function makePdfFile(name = 'paper.pdf', size = 1024, type = 'application/pdf') {
  const bytes = new Uint8Array(size);
  for (let i = 0; i < Math.min(size, 16); i += 1) bytes[i] = i;
  return new File([bytes], name, { type });
}

function seedSession(user) {
  authState.currentUser = user;
}

beforeEach(async () => {
  authState.currentUser = null;
  localStorage.clear();
  localStorage.removeItem(STORAGE_KEYS.adminPdfs);
  localStorage.removeItem(STORAGE_KEYS.adminMcqs);
  await clearPdfFiles();
  vi.stubGlobal('fetch', vi.fn(makeCurriculumFetch()));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('admin access control', () => {
  it('blocks students and guests from every admin action', async () => {
    await expect(getAdminData()).rejects.toThrow(/admin access required/i);
    await expect(createPendingMcq(VALID_MCQ)).rejects.toThrow(/admin access required/i);
    await expect(reviewPendingMcq('pend-1', 'approved')).rejects.toThrow(/admin access required/i);
    await expect(
      uploadPastPaperPdf({
        file: makePdfFile(),
        subject: 'Pakistan Affairs',
        year: '2024',
        title: 'Blocked upload',
      })
    ).rejects.toThrow(/admin access required/i);

    seedSession(STUDENT_USER);
    await expect(getAdminData()).rejects.toThrow(/admin access required/i);
    await expect(createPendingMcq(VALID_MCQ)).rejects.toThrow(/admin access required/i);
    await expect(reviewPendingMcq('pend-1', 'approved')).rejects.toThrow(/admin access required/i);
    await expect(
      uploadPastPaperPdf({
        file: makePdfFile(),
        subject: 'Pakistan Affairs',
        year: '2024',
        title: 'Blocked upload',
      })
    ).rejects.toThrow(/admin access required/i);
    expect(getUploadedPastPapers()).toHaveLength(0);
  });

  it('allows the admin session to load admin data', async () => {
    seedSession(ADMIN_USER);
    const res = await getAdminData();
    expect(res.data.pdfs).toEqual([]);
    expect(res.data.mcqs.map((m) => m.id)).toEqual(['pend-1', 'pend-2', 'pend-3']);
  });
});

describe('PDF validation', () => {
  it('accepts a valid PDF file', () => {
    expect(validatePdfFile(makePdfFile()).valid).toBe(true);
  });

  it('rejects non-PDF files', () => {
    expect(validatePdfFile(makePdfFile('notes.txt', 500, 'text/plain')).error).toMatch(
      /only pdf files/i
    );
    expect(validatePdfFile(makePdfFile('image.png', 500, 'image/png')).error).toMatch(
      /only pdf files/i
    );
    expect(validatePdfFile(makePdfFile('fake.pdf', 500, 'text/plain')).error).toMatch(
      /only pdf files/i
    );
  });

  it('rejects empty and oversized PDFs', () => {
    expect(validatePdfFile(makePdfFile('empty.pdf', 0, 'application/pdf')).error).toMatch(
      /empty/i
    );
    const huge = validatePdfFile(makePdfFile('huge.pdf', MAX_PDF_BYTES + 1, 'application/pdf'));
    expect(huge.valid).toBe(false);
    expect(huge.error).toMatch(/too large/i);
    expect(huge.error).toMatch(/5 MB/i);
  });

  it('rejects a missing file', () => {
    expect(validatePdfFile(null).valid).toBe(false);
  });
});

describe('uploadPastPaperPdf', () => {
  beforeEach(() => seedSession(ADMIN_USER));

  it('stores the actual PDF bytes in IndexedDB and metadata in localStorage', async () => {
    const file = makePdfFile('pakistan-affairs-2024.pdf', 2048);
    const progress = [];
    const res = await uploadPastPaperPdf({
      file,
      subject: 'Pakistan Affairs',
      year: '2024',
      title: 'Pakistan Affairs Paper 2024',
      onProgress: (value) => progress.push(value),
    });

    expect(res.data).toHaveLength(1);
    const entry = res.data[0];
    expect(entry).toMatchObject({
      fileName: 'pakistan-affairs-2024.pdf',
      title: 'Pakistan Affairs Paper 2024',
      subject: 'Pakistan Affairs',
      year: 2024,
      paperCode: 'CE-05',
      fileSize: 2048,
      source: 'upload',
    });
    expect(progress.length).toBeGreaterThan(0);
    expect(progress.at(-1)).toBe(100);

    const storedMeta = JSON.parse(localStorage.getItem(STORAGE_KEYS.adminPdfs));
    expect(storedMeta).toHaveLength(1);
    expect(storedMeta[0].id).toBe(entry.id);

    // Actual file is in IndexedDB, not localStorage
    expect(localStorage.getItem(STORAGE_KEYS.adminPdfs)).not.toContain('bytes');

    const blob = await getPdfFile(entry.id);
    expect(blob).toBeTruthy();
    expect(blob.type).toBe('application/pdf');
    expect(blob.size).toBe(2048);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(Array.from(bytes.slice(0, 4))).toEqual([0, 1, 2, 3]);
  });

  it('rejects invalid files, subjects, years and missing titles without saving', async () => {
    await expect(
      uploadPastPaperPdf({
        file: makePdfFile('notes.txt', 100, 'text/plain'),
        subject: 'Pakistan Affairs',
        year: '2024',
        title: 'Bad file',
      })
    ).rejects.toThrow(/only pdf files/i);

    await expect(
      uploadPastPaperPdf({
        file: makePdfFile(),
        subject: 'Not A Subject',
        year: '2024',
        title: 'Bad subject',
      })
    ).rejects.toThrow(/valid subject/i);

    await expect(
      uploadPastPaperPdf({
        file: makePdfFile(),
        subject: 'Pakistan Affairs',
        year: '24',
        title: 'Bad year',
      })
    ).rejects.toThrow(/valid exam year/i);

    await expect(
      uploadPastPaperPdf({
        file: makePdfFile(),
        subject: 'Pakistan Affairs',
        year: '2024',
        title: '   ',
      })
    ).rejects.toThrow(/paper title/i);

    expect(getUploadedPastPapers()).toHaveLength(0);
  });

  it('merges the uploaded paper into Past Papers with the correct subject and year', async () => {
    const file = makePdfFile('gsa-2025.pdf', 512);
    const res = await uploadPastPaperPdf({
      file,
      subject: 'General Science & Ability',
      year: '2025',
      title: 'General Science & Ability 2025',
    });
    const id = res.data[0].id;

    const filtered = await getPastPapers({ subject: 'General Science & Ability', year: '2025' });
    expect(filtered.data).toHaveLength(1);
    expect(filtered.data[0].id).toBe(id);
    expect(filtered.data[0].source).toBe('upload');

    const wrongYear = await getPastPapers({ subject: 'General Science & Ability', year: '2024' });
    expect(wrongYear.data).toHaveLength(0);

    const wrongSubject = await getPastPapers({ subject: 'Pakistan Affairs', year: '2025' });
    expect(wrongSubject.data).toHaveLength(0);

    const all = await getPastPapers({});
    expect(all.data[0].id).toBe(id);
    expect(all.data.some((p) => p.id === 'pp-pa-2024')).toBe(true);
  });
});

describe('MCQ creation and review pipeline', () => {
  beforeEach(() => seedSession(ADMIN_USER));

  it('creates a pending MCQ and validates the form payload', async () => {
    const res = await createPendingMcq(VALID_MCQ);
    expect(res.data).toHaveLength(4);
    expect(res.data[0]).toMatchObject({
      ...VALID_MCQ,
      status: 'pending',
    });

    await expect(createPendingMcq({ ...VALID_MCQ, prompt: '  ' })).rejects.toThrow(/prompt/i);
    await expect(
      createPendingMcq({ ...VALID_MCQ, options: ['A', '', 'C', 'D'] })
    ).rejects.toThrow(/all four/i);
    await expect(createPendingMcq({ ...VALID_MCQ, options: ['A', 'B'] })).rejects.toThrow(
      /four answer options/i
    );
    await expect(createPendingMcq({ ...VALID_MCQ, correctIndex: 9 })).rejects.toThrow(
      /which option is correct/i
    );
    await expect(createPendingMcq({ ...VALID_MCQ, subject: 'Nope' })).rejects.toThrow(/subject/i);
  });

  it('keeps pending and rejected MCQs hidden from students everywhere', async () => {
    const created = await createPendingMcq(VALID_MCQ);
    const newId = created.data[0].id;
    const pendingPrompt = VALID_MCQ.prompt;

    expect(getApprovedMcqs()).toHaveLength(0);

    // Approve one seeded MCQ, reject another, leave one pending and the new one pending
    await reviewPendingMcq('pend-1', 'approved');
    await reviewPendingMcq('pend-2', 'rejected');

    const approvedPrompts = ['Which article of the 1973 Constitution establishes the Council of Common Interests (CCI)?'];
    const hiddenPrompts = [
      pendingPrompt,
      'Which regional corridor links western China to Gwadar Port?',
      'Choose the correct antonym for "MITIGATE":',
    ];

    const curriculum = await getCurriculum();
    const allQuizPrompts = curriculum.data.flatMap((subject) =>
      subject.topics.flatMap((topic) =>
        topic.lessons.flatMap((lesson) => lesson.quiz.map((q) => q.prompt))
      )
    );
    for (const prompt of approvedPrompts) expect(allQuizPrompts).toContain(prompt);
    for (const prompt of hiddenPrompts) expect(allQuizPrompts).not.toContain(prompt);

    const mpt = buildSampleMptQuestions();
    const mptPrompts = mpt.map((q) => q.prompt);
    for (const prompt of approvedPrompts) expect(mptPrompts).toContain(prompt);
    for (const prompt of hiddenPrompts) expect(mptPrompts).not.toContain(prompt);
    expect(mpt).toHaveLength(200);
    expect(mpt[0].id).toBe('mpt-q-1');
    expect(mpt.at(-1).id).toBe('mpt-q-200');
    // Approved Pakistan Affairs question is injected in General Knowledge section
    const injected = mpt.find((q) => q.prompt === approvedPrompts[0]);
    expect(injected.sectionId).toBe('general-knowledge');
    expect(injected.id).toMatch(/^mpt-admin-/);

    const grand = buildGrandTestExam({
      selectedOptionalIds: [
        'international-relations',
        'physics',
        'public-administration',
        'history-usa',
      ],
    });
    const grandPrompts = grand.questions.map((q) => q.prompt);
    expect(grandPrompts).toContain(approvedPrompts[0]);
    for (const prompt of hiddenPrompts) expect(grandPrompts).not.toContain(prompt);
    expect(grand.questions).toHaveLength(100);
    expect(new Set(grand.questions.map((q) => q.id)).size).toBe(100);

    // Rejecting the previously approved question hides it again
    await reviewPendingMcq('pend-1', 'rejected');
    expect(getApprovedMcqs()).toHaveLength(0);
    const afterReject = await getCurriculum();
    const quizPromptsAfter = afterReject.data.flatMap((subject) =>
      subject.topics.flatMap((topic) =>
        topic.lessons.flatMap((lesson) => lesson.quiz.map((q) => q.prompt))
      )
    );
    expect(quizPromptsAfter).not.toContain(approvedPrompts[0]);
    expect(buildSampleMptQuestions().map((q) => q.prompt)).not.toContain(approvedPrompts[0]);
    expect(newId).toBeTruthy();
  });

  it('publishes a newly created MCQ to quizzes and both tests once approved', async () => {
    const created = await createPendingMcq(VALID_MCQ);
    const newId = created.data[0].id;
    expect(getApprovedMcqs()).toHaveLength(0);

    await reviewPendingMcq(newId, 'approved');
    const approved = getApprovedMcqs();
    expect(approved).toHaveLength(1);
    expect(approved[0].prompt).toBe(VALID_MCQ.prompt);

    const curriculum = await getCurriculum();
    const pakistanAffairs = curriculum.data.find((s) => s.id === 'pakistan-affairs');
    const approvedTopic = pakistanAffairs.topics.find((t) => t.id.startsWith('approved-topic-'));
    expect(approvedTopic.lessons[0].quiz[0]).toMatchObject({
      prompt: VALID_MCQ.prompt,
      options: VALID_MCQ.options,
      correctIndex: 0,
    });

    const mpt = buildSampleMptQuestions();
    expect(mpt.some((q) => q.id === `mpt-admin-${newId}`)).toBe(true);

    const grand = buildGrandTestExam({
      selectedOptionalIds: [
        'international-relations',
        'physics',
        'public-administration',
        'history-usa',
      ],
    });
    const paQuestion = grand.questions.find((q) => q.id === `grand-admin-${newId}`);
    expect(paQuestion.sectionId).toBe('pakistan-affairs');
    expect(paQuestion.prompt).toBe(VALID_MCQ.prompt);

    await reviewPendingMcq(newId, 'rejected');
    expect(getApprovedMcqs()).toHaveLength(0);
    expect(buildSampleMptQuestions().some((q) => q.id === `mpt-admin-${newId}`)).toBe(false);
    expect(clearExamProgress).toBeTypeOf('function');
  });

  it('rejects invalid review decisions and unknown ids', async () => {
    await expect(reviewPendingMcq('pend-1', 'published')).rejects.toThrow(/approved or rejected/i);
    await expect(reviewPendingMcq('missing', 'approved')).rejects.toThrow(/could not be found/i);
  });
});

describe('approved MCQ placement maps', () => {
  it('maps every admin subject to a section and grand subject', () => {
    for (const subject of ADMIN_SUBJECTS) {
      expect(ADMIN_MCQ_TO_MPT_SECTION[subject]).toBeTruthy();
      expect(ADMIN_MCQ_TO_GRAND_SUBJECT[subject]).toBeTruthy();
    }
  });

  it('does not mutate the base curriculum and creates subjects for unmatched admin subjects', () => {
    const baseTopicCounts = CURRICULUM_FIXTURE.map((s) => s.topics.length);
    const merged = mergeApprovedMcqsIntoCurriculum(CURRICULUM_FIXTURE, [
      {
        id: 'ca-1',
        subject: 'Current Affairs',
        prompt: 'Test CA question',
        options: ['A', 'B', 'C', 'D'],
        correctIndex: 1,
        status: 'approved',
      },
    ]);
    expect(CURRICULUM_FIXTURE.map((s) => s.topics.length)).toEqual(baseTopicCounts);
    const adminSubject = merged.find((s) => s.id === 'admin-subject-current-affairs');
    expect(adminSubject).toBeTruthy();
    expect(adminSubject.topics[0].lessons[0].quiz[0].prompt).toBe('Test CA question');
  });
});
