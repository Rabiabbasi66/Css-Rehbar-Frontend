import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./authService', () => ({
  getAuthToken: vi.fn(async () => 'test-token'),
}));

import {
  ADMIN_MCQ_TO_GRAND_SUBJECT,
  ADMIN_MCQ_TO_MPT_SECTION,
  ADMIN_SUBJECTS,
  ADMIN_YEARS,
  MAX_PDF_BYTES,
  PAPER_CODES_BY_SUBJECT,
  createPendingMcq,
  getAdminData,
  reviewPendingMcq,
  uploadPastPaperPdf,
  validatePdfFile,
} from './adminService';
import { extractApprovedMcqsFromCurriculum } from './studyLibraryService';

const VALID_MCQ = {
  subject: 'Pakistan Affairs',
  year: '2024',
  prompt: 'Which body resolves disputes between provinces over water shares?',
  options: ['IRSA', 'NEPRA', 'OGRA', 'PSO'],
  correctIndex: 0,
};

const PAPER = {
  id: 'pp-1',
  subject: 'Pakistan Affairs',
  year: 2024,
  paperCode: 'CE-05',
  title: 'Pakistan Affairs Paper 2024',
  fileName: 'paper-2024.pdf',
  fileSize: 2048,
  source: 'upload',
  pdfUrl: '/api/past-papers/pp-1/file',
};

function makeResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === undefined ? '' : JSON.stringify(payload)),
  };
}

function makePdfFile(name = 'paper.pdf', size = 1024, type = 'application/pdf') {
  const bytes = new Uint8Array(size);
  bytes[0] = 0x25;
  bytes[1] = 0x50;
  bytes[2] = 0x44;
  bytes[3] = 0x46;
  return new File([bytes], name, { type });
}

function makeAdminBackend(initial = {}) {
  const state = {
    pdfs: initial.pdfs ? [...initial.pdfs] : [],
    mcqs: initial.mcqs ? [...initial.mcqs] : [],
  };
  const fetchMock = vi.fn(async (url, options = {}) => {
    const target = String(url);
    const method = (options.method || 'GET').toUpperCase();
    if (target.endsWith('/api/admin/content') && method === 'GET') {
      return makeResponse(200, { pdfs: state.pdfs, mcqs: state.mcqs });
    }
    if (target.endsWith('/api/admin/past-papers') && method === 'POST') {
      const formData = options.body;
      const created = {
        ...PAPER,
        id: `pp-${state.pdfs.length + 1}`,
        subject: formData.get('subject'),
        year: Number(formData.get('year')),
        title: formData.get('title'),
        fileName: formData.get('file')?.name || 'paper.pdf',
        fileSize: formData.get('file')?.size || 0,
        pdfUrl: `/api/past-papers/pp-${state.pdfs.length + 1}/file`,
      };
      state.pdfs = [created, ...state.pdfs];
      return makeResponse(201, created);
    }
    if (target.endsWith('/api/admin/mcqs') && method === 'POST') {
      const body = JSON.parse(options.body);
      const created = {
        id: `mcq-${state.mcqs.length + 1}`,
        ...body,
        status: 'pending',
      };
      state.mcqs = [created, ...state.mcqs];
      return makeResponse(201, created);
    }
    if (target.includes('/api/admin/mcqs/') && method === 'PATCH') {
      const id = decodeURIComponent(target.split('/api/admin/mcqs/')[1]);
      const body = JSON.parse(options.body);
      const index = state.mcqs.findIndex((item) => item.id === id);
      if (index < 0) {
        return makeResponse(404, {
          error: { code: 'MCQ_NOT_FOUND', message: 'The requested MCQ was not found.' },
        });
      }
      state.mcqs[index] = { ...state.mcqs[index], status: body.decision };
      return makeResponse(200, state.mcqs[index]);
    }
    throw new Error(`Unexpected fetch: ${method} ${target}`);
  });
  return { fetchMock, state };
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('subject catalog and validation', () => {
  it('includes all compulsory and optional FPSC subjects with codes', () => {
    expect(ADMIN_SUBJECTS).toContain('Pakistan Affairs');
    expect(ADMIN_SUBJECTS).toContain('Current Affairs');
    expect(ADMIN_SUBJECTS).toContain('Accountancy & Auditing');
    expect(ADMIN_SUBJECTS).toContain('Balochi');
    expect(new Set(ADMIN_SUBJECTS).size).toBe(ADMIN_SUBJECTS.length);
    expect(ADMIN_SUBJECTS.length).toBeGreaterThan(50);
    expect(PAPER_CODES_BY_SUBJECT['Pakistan Affairs']).toBe('CE-05');
    expect(PAPER_CODES_BY_SUBJECT['International Relations']).toBe('OP-01-05');
    expect(ADMIN_YEARS[0]).toBe('2026');
    expect(ADMIN_YEARS.at(-1)).toBe('2021');
  });

  it('maps every admin subject to an MPT section and Grand Test subject', () => {
    for (const subject of ADMIN_SUBJECTS) {
      expect(ADMIN_MCQ_TO_MPT_SECTION[subject]).toBeTruthy();
      expect(ADMIN_MCQ_TO_GRAND_SUBJECT[subject]).toBeTruthy();
    }
    expect(ADMIN_MCQ_TO_MPT_SECTION['English Essay']).toBe('english');
    expect(ADMIN_MCQ_TO_MPT_SECTION['Physics']).toBe('general-abilities');
    expect(ADMIN_MCQ_TO_MPT_SECTION['Urdu Literature']).toBe('urdu');
    expect(ADMIN_MCQ_TO_MPT_SECTION['Pakistan Affairs']).toBe('general-knowledge');
    expect(ADMIN_MCQ_TO_GRAND_SUBJECT['Current Affairs']).toBe('current-affairs');
  });

  it('accepts a valid PDF file', () => {
    expect(validatePdfFile(makePdfFile()).valid).toBe(true);
  });

  it('rejects non-PDF, empty, oversized and missing files', () => {
    expect(validatePdfFile(null).valid).toBe(false);
    expect(validatePdfFile(makePdfFile('notes.txt', 500, 'text/plain')).error).toMatch(
      /only pdf files/i
    );
    expect(validatePdfFile(makePdfFile('fake.pdf', 500, 'text/plain')).error).toMatch(
      /only pdf files/i
    );
    expect(validatePdfFile(makePdfFile('empty.pdf', 0, 'application/pdf')).error).toMatch(
      /empty/i
    );
    const huge = validatePdfFile(makePdfFile('huge.pdf', MAX_PDF_BYTES + 1, 'application/pdf'));
    expect(huge.valid).toBe(false);
    expect(huge.error).toMatch(/too large/i);
    expect(huge.error).toMatch(/5 MB/i);
  });
});

describe('admin service backend calls', () => {
  it('loads admin content from the backend with the auth token', async () => {
    const { fetchMock } = makeAdminBackend({ pdfs: [PAPER], mcqs: [{ id: 'm1', status: 'pending' }] });
    vi.stubGlobal('fetch', fetchMock);
    const res = await getAdminData();
    expect(res.data.pdfs).toEqual([PAPER]);
    expect(res.data.mcqs).toEqual([{ id: 'm1', status: 'pending' }]);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8000/api/admin/content',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: 'Bearer test-token' }),
      })
    );
  });

  it('surfaces backend authorization errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        makeResponse(403, {
          error: { code: 'FORBIDDEN', message: 'Admin role required for this operation.' },
        })
      )
    );
    await expect(getAdminData()).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Admin role required for this operation.',
    });
  });

  it('uploads a PDF as multipart form data and refreshes the server list', async () => {
    const { fetchMock } = makeAdminBackend();
    vi.stubGlobal('fetch', fetchMock);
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
    expect(res.data[0]).toMatchObject({
      fileName: 'pakistan-affairs-2024.pdf',
      title: 'Pakistan Affairs Paper 2024',
      subject: 'Pakistan Affairs',
      year: 2024,
      paperCode: 'CE-05',
      fileSize: 2048,
      source: 'upload',
      pdfUrl: '/api/past-papers/pp-1/file',
    });
    expect(progress.at(-1)).toBe(100);

    const uploadCall = fetchMock.mock.calls.find(
      ([url, options]) =>
        String(url) === 'http://localhost:8000/api/admin/past-papers' &&
        options.method === 'POST'
    );
    expect(uploadCall).toBeTruthy();
    const [, options] = uploadCall;
    expect(options.headers.Authorization).toBe('Bearer test-token');
    expect(options.headers['Content-Type']).toBeUndefined();
    expect(options.body).toBeInstanceOf(FormData);
    expect(options.body.get('title')).toBe('Pakistan Affairs Paper 2024');
    expect(options.body.get('subject')).toBe('Pakistan Affairs');
    expect(options.body.get('year')).toBe('2024');
    expect(options.body.get('file').name).toBe('pakistan-affairs-2024.pdf');
  });

  it('rejects invalid upload inputs before calling the backend', async () => {
    const { fetchMock } = makeAdminBackend();
    vi.stubGlobal('fetch', fetchMock);
    const base = { file: makePdfFile(), subject: 'Pakistan Affairs', year: '2024', title: 'Ok' };

    await expect(
      uploadPastPaperPdf({ ...base, file: makePdfFile('notes.txt', 100, 'text/plain') })
    ).rejects.toThrow(/only pdf files/i);
    await expect(uploadPastPaperPdf({ ...base, subject: 'Not A Subject' })).rejects.toThrow(
      /valid subject/i
    );
    await expect(uploadPastPaperPdf({ ...base, year: '24' })).rejects.toThrow(/valid exam year/i);
    await expect(uploadPastPaperPdf({ ...base, title: '   ' })).rejects.toThrow(/paper title/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('creates a pending MCQ through the backend and validates the payload', async () => {
    const { fetchMock } = makeAdminBackend();
    vi.stubGlobal('fetch', fetchMock);
    const res = await createPendingMcq(VALID_MCQ);
    expect(res.data).toHaveLength(1);
    expect(res.data[0]).toMatchObject({ ...VALID_MCQ, status: 'pending' });

    const postCall = fetchMock.mock.calls.find(([url, options]) =>
      String(url).endsWith('/api/admin/mcqs') && options.method === 'POST'
    );
    expect(JSON.parse(postCall[1].body)).toEqual(VALID_MCQ);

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

  it('reviews an MCQ through the backend and rejects invalid decisions', async () => {
    const { fetchMock } = makeAdminBackend({
      mcqs: [{ id: 'mcq-1', ...VALID_MCQ, status: 'pending' }],
    });
    vi.stubGlobal('fetch', fetchMock);
    const approved = await reviewPendingMcq('mcq-1', 'approved');
    expect(approved.data[0].status).toBe('approved');
    const patchCall = fetchMock.mock.calls.find(([url, options]) =>
      String(url).endsWith('/api/admin/mcqs/mcq-1') && options.method === 'PATCH'
    );
    expect(JSON.parse(patchCall[1].body)).toEqual({ decision: 'approved' });

    const rejected = await reviewPendingMcq('mcq-1', 'rejected');
    expect(rejected.data[0].status).toBe('rejected');
    await expect(reviewPendingMcq('mcq-1', 'published')).rejects.toThrow(/approved or rejected/i);
    await expect(reviewPendingMcq('', 'approved')).rejects.toThrow(/could not be found/i);
  });

  it('surfaces backend validation errors for review', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        makeResponse(404, {
          error: { code: 'MCQ_NOT_FOUND', message: 'The requested MCQ was not found.' },
        })
      )
    );
    await expect(reviewPendingMcq('missing', 'approved')).rejects.toMatchObject({
      status: 404,
      code: 'MCQ_NOT_FOUND',
    });
  });
});

describe('approved MCQs extracted from curriculum', () => {
  const approvedMcq = {
    id: 'mcq-42',
    subject: 'Pakistan Affairs',
    prompt: 'Approved curriculum question?',
    options: ['A', 'B', 'C', 'D'],
    correctIndex: 2,
  };
  const approvedCurriculum = [
    {
      id: 'pakistan-affairs',
      code: 'CE-05',
      title: 'Pakistan Affairs',
      topics: [
        {
          id: 'approved-topic-pakistan-affairs',
          title: 'Approved Practice MCQs',
          lessons: [
            {
              id: 'approved-lesson-admin',
              title: 'Admin-Approved Practice MCQs',
              quiz: [
                {
                  id: 'admin-mcq-42',
                  prompt: approvedMcq.prompt,
                  options: approvedMcq.options,
                  correctIndex: approvedMcq.correctIndex,
                  explanation: 'Correct answer: C',
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: 'current-affairs',
      code: 'CE-04',
      title: 'Current Affairs',
      topics: [
        {
          id: 'ca-topic',
          title: 'Regular topic',
          lessons: [{ id: 'ca-lesson', quiz: [{ id: 'ca-q1', prompt: 'Ignored seed', options: ['x'], correctIndex: 0 }] }],
        },
      ],
    },
  ];

  it('extracts only approved-topic admin questions from the curriculum', () => {
    const extracted = extractApprovedMcqsFromCurriculum(approvedCurriculum);
    expect(extracted).toEqual([
      {
        id: 'mcq-42',
        subject: 'Pakistan Affairs',
        prompt: approvedMcq.prompt,
        options: approvedMcq.options,
        correctIndex: 2,
      },
    ]);
  });
});
