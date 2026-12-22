import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AdminPage } from '../pages/AdminPage';
import { PastPapersView } from '../components/prepare/PastPapersView';
import { CURRICULUM_FIXTURE } from './curriculumFixture';

vi.mock('../services/authService', () => ({
  ROLES: { STUDENT: 'student', ADMIN: 'admin' },
  getCurrentSessionUser: () => null,
  getAuthToken: vi.fn(async () => 'test-token'),
}));

function makeResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === undefined ? '' : JSON.stringify(payload)),
    json: async () => (payload === undefined ? null : payload),
    blob: async () => new Blob(['%PDF-1.4 fake']),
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

function renderWithRouter(ui) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

function makeBackend(initial = {}) {
  const state = {
    pdfs: initial.pdfs ? [...initial.pdfs] : [],
    mcqs: initial.mcqs ? [...initial.mcqs] : [],
  };
  const fetchMock = vi.fn(async (url, options = {}) => {
    const target = String(url);
    const parsed = new URL(target);
    const method = (options.method || 'GET').toUpperCase();

    if (parsed.pathname === '/api/curriculum' && method === 'GET') {
      return makeResponse(200, { subjects: CURRICULUM_FIXTURE });
    }
    if (parsed.pathname === '/api/admin/content' && method === 'GET') {
      return makeResponse(200, { pdfs: state.pdfs, mcqs: state.mcqs });
    }
    if (parsed.pathname === '/api/admin/past-papers' && method === 'POST') {
      await new Promise((resolve) => setTimeout(resolve, 25));
      const formData = options.body;
      const id = `pp-${state.pdfs.length + 1}`;
      const created = {
        id,
        subject: formData.get('subject'),
        year: Number(formData.get('year')),
        paperCode: 'CE-05',
        title: formData.get('title'),
        fileName: formData.get('file')?.name || 'paper.pdf',
        fileSize: formData.get('file')?.size || 0,
        source: 'upload',
        pdfUrl: `/api/past-papers/${id}/file`,
      };
      state.pdfs = [created, ...state.pdfs];
      return makeResponse(201, created);
    }
    if (parsed.pathname === '/api/study-plan' && method === 'GET') {
      return makeResponse(200, { selectedOptionalIds: [] });
    }
    if (/^\/api\/past-papers\/[^/]+\/file$/.test(parsed.pathname) && method === 'GET') {
      const id = decodeURIComponent(parsed.pathname.split('/')[3]);
      const paper = state.pdfs.find((item) => item.id === id);
      if (!paper || !paper.pdfUrl) {
        return makeResponse(404, {
          error: {
            code: 'PAST_PAPER_FILE_NOT_FOUND',
            message: 'The past paper PDF file was not found.',
          },
        });
      }
      return makeResponse(200);
    }
    if (parsed.pathname === '/api/past-papers' && method === 'GET') {
      const subject = parsed.searchParams.get('subject') || 'All';
      const year = parsed.searchParams.get('year') || 'All';
      const papers = state.pdfs.filter(
        (paper) =>
          (subject === 'All' || paper.subject === subject) &&
          (year === 'All' || String(paper.year) === year)
      );
      return makeResponse(200, { papers });
    }
    if (parsed.pathname === '/api/admin/mcqs' && method === 'POST') {
      const body = JSON.parse(options.body);
      const created = {
        ...body,
        id: `mcq-${state.mcqs.length + 1}`,
        status: 'pending',
      };
      state.mcqs = [created, ...state.mcqs];
      return makeResponse(201, created);
    }
    if (parsed.pathname.startsWith('/api/admin/mcqs/') && method === 'PATCH') {
      const id = decodeURIComponent(parsed.pathname.split('/api/admin/mcqs/')[1]);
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
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn());
  URL.createObjectURL = vi.fn(() => 'blob:mock-pdf');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Admin page upload area', () => {
  it('shows the dropzone with accepted formats, size limit and server storage copy', async () => {
    const { fetchMock } = makeBackend();
    vi.stubGlobal('fetch', fetchMock);
    renderWithRouter(<AdminPage />);
    await screen.findByRole('heading', { name: /admin content console/i });

    const dropzone = screen.getByTestId('pdf-dropzone');
    expect(dropzone.textContent).toMatch(/drag and drop a pdf/i);
    expect(dropzone.textContent).toMatch(/pdf only/i);
    expect(dropzone.textContent).toMatch(/5 MB/i);
    expect(dropzone.textContent).toMatch(/stored on server/i);

    const input = screen.getByLabelText(/choose pdf/i);
    expect(input.getAttribute('accept')).toBe('.pdf,application/pdf');
  });

  it('rejects non-PDF and oversized files dropped on the dropzone', async () => {
    const { fetchMock } = makeBackend();
    vi.stubGlobal('fetch', fetchMock);
    renderWithRouter(<AdminPage />);
    await screen.findByRole('heading', { name: /admin content console/i });
    const dropzone = screen.getByTestId('pdf-dropzone');

    fireEvent.drop(dropzone, {
      dataTransfer: { files: [makePdfFile('notes.txt', 200, 'text/plain')] },
    });
    expect((await screen.findByRole('alert')).textContent).toMatch(/only pdf files/i);

    fireEvent.drop(dropzone, {
      dataTransfer: {
        files: [makePdfFile('huge.pdf', 5 * 1024 * 1024 + 10, 'application/pdf')],
      },
    });
    expect((await screen.findByRole('alert')).textContent).toMatch(/too large/i);

    expect(screen.queryByText(/notes\.txt/)).toBeNull();
    expect(screen.queryByText(/huge\.pdf/)).toBeNull();
  });

  it('uploads a dropped PDF to the backend and serves it in Past Papers after remount', async () => {
    const { fetchMock, state } = makeBackend();
    vi.stubGlobal('fetch', fetchMock);
    const adminView = renderWithRouter(<AdminPage />);
    await screen.findByRole('heading', { name: /admin content console/i });
    const dropzone = screen.getByTestId('pdf-dropzone');
    const file = makePdfFile('pakistan-affairs-2025.pdf', 4096);

    fireEvent.dragOver(dropzone, { dataTransfer: { files: [file] } });
    fireEvent.drop(dropzone, { dataTransfer: { files: [file] } });

    expect(await screen.findByText(/pakistan-affairs-2025\.pdf/)).toBeTruthy();
    expect(screen.getByLabelText(/paper title/i).value).toBe('pakistan-affairs-2025');

    fireEvent.change(screen.getByLabelText(/^subject$/i, { selector: '#pdf-subject' }), {
      target: { value: 'Pakistan Affairs' },
    });
    fireEvent.change(screen.getByLabelText(/^year$/i, { selector: '#pdf-year' }), {
      target: { value: '2025' },
    });

    fireEvent.click(screen.getByRole('button', { name: /tag & upload pdf/i }));

    const progressbar = await screen.findByRole('progressbar');
    expect(progressbar.getAttribute('aria-valuemin')).toBe('0');
    expect(progressbar.getAttribute('aria-valuemax')).toBe('100');

    await screen.findByText(/now listed in past papers/i, {}, { timeout: 4000 });
    await waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull());

    expect(state.pdfs).toHaveLength(1);
    const entry = state.pdfs[0];
    expect(entry.subject).toBe('Pakistan Affairs');
    expect(entry.year).toBe(2025);
    expect(entry.title).toBe('pakistan-affairs-2025');
    expect(entry.fileSize).toBe(4096);
    expect(screen.getByText(/pakistan-affairs-2025\.pdf • Pakistan Affairs • 2025/)).toBeTruthy();

    adminView.unmount();

    const studentView = renderWithRouter(
      <PastPapersView bookmarkedIds={[]} onToggleBookmark={() => {}} />
    );

    expect(await screen.findByText('pakistan-affairs-2025')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/subject/i, { selector: '#pp-subject' }), {
      target: { value: 'Pakistan Affairs' },
    });
    fireEvent.change(screen.getByLabelText(/year/i, { selector: '#pp-year' }), {
      target: { value: '2025' },
    });
    expect(await screen.findByText('pakistan-affairs-2025')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /open pdf viewer/i }));
    const iframe = await screen.findByTitle('pakistan-affairs-2025 PDF');
    // Authenticated blob URL, not a bare backend URL.
    expect(iframe.getAttribute('src')).toBe('blob:mock-pdf');
    expect(screen.getByText(/pdf viewer • past paper/i)).toBeTruthy();
    const download = screen.getByRole('link', { name: /download pdf/i });
    expect(download.getAttribute('href')).toBe('blob:mock-pdf');
    expect(download.getAttribute('download')).toBe('pakistan-affairs-2025.pdf');

    studentView.unmount();
  });

  it('shows an error when a paper has no attached PDF URL', async () => {
    const { fetchMock } = makeBackend({
      pdfs: [
        {
          id: 'pp-missing',
          fileName: 'missing.pdf',
          title: 'Missing File Paper',
          subject: 'Pakistan Affairs',
          year: 2025,
          paperCode: 'CE-05',
          fileSize: 1024,
          source: 'upload',
          pdfUrl: null,
        },
      ],
    });
    vi.stubGlobal('fetch', fetchMock);
    renderWithRouter(<PastPapersView bookmarkedIds={[]} onToggleBookmark={() => {}} />);
    const titleEl = await screen.findByText('Missing File Paper');
    fireEvent.click(
      within(titleEl.parentElement).getByRole('button', { name: /open pdf viewer/i })
    );
    expect(await screen.findByText(/could not open pdf/i)).toBeTruthy();
    expect(screen.getByText(/pdf file was not found/i)).toBeTruthy();
  });
});

describe('Admin page MCQ creation and approval', () => {
  it('creates pending MCQs, approves one, and rejects another through the backend', async () => {
    const { fetchMock, state } = makeBackend();
    vi.stubGlobal('fetch', fetchMock);
    renderWithRouter(<AdminPage />);
    await screen.findByRole('heading', { name: /admin content console/i });

    const firstPrompt = 'Which city hosts the Secretariat of SAARC?';
    const fillMcq = (prompt, options) => {
      fireEvent.change(screen.getByLabelText(/question prompt/i), {
        target: { value: prompt },
      });
      options.forEach((value, idx) => {
        fireEvent.change(
          screen.getByLabelText(new RegExp(`option ${'ABCD'[idx]}`, 'i'), {
            selector: `#mcq-option-${idx}`,
          }),
          { target: { value } }
        );
      });
      fireEvent.change(screen.getByLabelText(/correct option/i), { target: { value: '0' } });
      fireEvent.click(screen.getByRole('button', { name: /add pending mcq/i }));
    };

    fireEvent.change(screen.getByLabelText(/^subject$/i, { selector: '#mcq-subject' }), {
      target: { value: 'Current Affairs' },
    });
    fillMcq(firstPrompt, ['Kathmandu', 'Islamabad', 'Colombo', 'Dhaka']);

    expect(
      await screen.findByText(/pending mcq created/i, {}, { timeout: 3000 })
    ).toBeTruthy();
    expect(await screen.findByText(firstPrompt)).toBeTruthy();
    expect(state.mcqs).toHaveLength(1);
    expect(state.mcqs[0].status).toBe('pending');
    expect(state.mcqs[0].year).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: /^approve$/i })[0]);
    expect(
      await screen.findByText(/approved — live for students in quizzes and tests/i, {}, { timeout: 3000 })
    ).toBeTruthy();
    expect(state.mcqs[0].status).toBe('approved');
    expect(screen.getByText(/pending 0 • approved 1 • rejected 0/i)).toBeTruthy();

    const secondPrompt = 'Which river is the longest in Pakistan?';
    fillMcq(secondPrompt, ['Indus', 'Jhelum', 'Chenab', 'Ravi']);
    expect(await screen.findByText(secondPrompt)).toBeTruthy();
    expect(state.mcqs).toHaveLength(2);

    const secondItem = screen
      .getByText(secondPrompt, { exact: true })
      .closest('[class*="mcqItem"]');
    fireEvent.click(within(secondItem).getByRole('button', { name: /^reject$/i }));
    expect(
      await screen.findByText(/rejected — hidden from students/i, {}, { timeout: 3000 })
    ).toBeTruthy();
    expect(state.mcqs.find((item) => item.prompt === secondPrompt).status).toBe('rejected');
    expect(screen.getByText(/pending 0 • approved 1 • rejected 1/i)).toBeTruthy();
  });

  it('shows client-side validation errors from the create form', async () => {
    const { fetchMock } = makeBackend();
    vi.stubGlobal('fetch', fetchMock);
    renderWithRouter(<AdminPage />);
    await screen.findByRole('heading', { name: /admin content console/i });
    fireEvent.click(screen.getByRole('button', { name: /add pending mcq/i }));
    const alert = await screen.findByText(/enter the question prompt/i, {}, { timeout: 3000 });
    expect(alert).toBeTruthy();
    const postCalls = fetchMock.mock.calls.filter(
      ([url, options]) => String(url).endsWith('/api/admin/mcqs') && options?.method === 'POST'
    );
    expect(postCalls).toHaveLength(0);
  });
});
