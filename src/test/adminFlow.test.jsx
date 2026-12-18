import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AdminPage } from '../pages/AdminPage';
import { PastPapersView } from '../components/prepare/PastPapersView';
import { ROLES } from '../services/authService';
import { getApprovedMcqs } from '../services/adminService';

const authState = vi.hoisted(() => ({ currentUser: null }));
vi.mock('../services/authService', () => ({
  ROLES: { STUDENT: 'student', ADMIN: 'admin' },
  getCurrentSessionUser: () => authState.currentUser,
  getAuthToken: vi.fn(async () => 'test-token'),
}));
import { clearPdfFiles, getPdfFile } from '../services/pdfFileStore';
import { STORAGE_KEYS } from '../config/storageKeys';
import { getCurriculum } from '../services/studyLibraryService';
import { makeCurriculumFetch } from './curriculumFixture';

const ADMIN_USER = {
  uid: 'dev-demo-admin',
  name: 'Demo Admin',
  email: 'admin@cssrehbar.dev',
  role: ROLES.ADMIN,
  emailVerified: true,
  provider: 'password',
  createdAt: new Date().toISOString(),
};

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

beforeEach(async () => {
  localStorage.clear();
  await clearPdfFiles();
  authState.currentUser = ADMIN_USER;
  vi.stubGlobal('fetch', vi.fn(makeCurriculumFetch()));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Admin page upload area', () => {
  it('shows the dropzone with accepted formats and size limit', async () => {
    renderWithRouter(<AdminPage />);
    await screen.findByRole('heading', { name: /admin content console/i });

    const dropzone = screen.getByTestId('pdf-dropzone');
    expect(dropzone.textContent).toMatch(/drag and drop a pdf/i);
    expect(dropzone.textContent).toMatch(/pdf only/i);
    expect(dropzone.textContent).toMatch(/5 MB/i);

    const input = screen.getByLabelText(/choose pdf/i);
    expect(input.getAttribute('accept')).toBe('.pdf,application/pdf');
  });

  it('rejects non-PDF and oversized files dropped on the dropzone', async () => {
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

  it('uploads a dropped PDF with progress, persists it in IndexedDB, and shows it in Past Papers after remount', async () => {
    const adminView = renderWithRouter(<AdminPage />);
    await screen.findByRole('heading', { name: /admin content console/i });
    const dropzone = screen.getByTestId('pdf-dropzone');
    const file = makePdfFile('pakistan-affairs-2025.pdf', 4096);

    fireEvent.dragOver(dropzone, { dataTransfer: { files: [file] } });
    fireEvent.drop(dropzone, { dataTransfer: { files: [file] } });

    expect(await screen.findByText(/pakistan-affairs-2025\.pdf/)).toBeTruthy();
    // Title was auto-filled from the filename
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

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.adminPdfs));
    expect(stored).toHaveLength(1);
    const entry = stored[0];
    expect(entry.subject).toBe('Pakistan Affairs');
    expect(entry.year).toBe(2025);

    const blob = await getPdfFile(entry.id);
    expect(blob).toBeTruthy();
    expect(blob.size).toBe(4096);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x25, 0x50, 0x44, 0x46]);

    adminView.unmount();

    // Simulate a refresh: new component instance loads metadata from storage
    const studentView = renderWithRouter(
      <PastPapersView bookmarkedIds={[]} onToggleBookmark={() => {}} />
    );

    expect(await screen.findByText('pakistan-affairs-2025')).toBeTruthy();

    // Filtering by subject and year keeps the uploaded paper
    fireEvent.change(screen.getByLabelText(/subject/i, { selector: '#pp-subject' }), {
      target: { value: 'Pakistan Affairs' },
    });
    fireEvent.change(screen.getByLabelText(/year/i, { selector: '#pp-year' }), {
      target: { value: '2025' },
    });
    expect(await screen.findByText('pakistan-affairs-2025')).toBeTruthy();

    // Open in the viewer and confirm a blob URL backed by the stored PDF
    fireEvent.click(screen.getByRole('button', { name: /open pdf viewer/i }));
    const iframe = await screen.findByTitle('pakistan-affairs-2025 PDF');
    expect(iframe.getAttribute('src')).toMatch(/^blob:/);
    expect(screen.getByText(/pdf viewer • uploaded paper/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /download pdf/i })).toBeTruthy();

    studentView.unmount();
  });

  it('shows an error when opening an uploaded paper whose PDF bytes are missing', async () => {
    localStorage.setItem(
      STORAGE_KEYS.adminPdfs,
      JSON.stringify([
        {
          id: 'pdf-missing',
          fileName: 'missing.pdf',
          title: 'Missing File Paper',
          subject: 'Pakistan Affairs',
          year: 2025,
          paperCode: 'CE-05',
          fileSize: 1024,
          source: 'upload',
          uploadedAt: new Date().toISOString(),
        },
      ])
    );
    renderWithRouter(<PastPapersView bookmarkedIds={[]} onToggleBookmark={() => {}} />);
    const titleEl = await screen.findByText('Missing File Paper');
    fireEvent.click(
      within(titleEl.parentElement).getByRole('button', { name: /open pdf viewer/i })
    );
    expect(await screen.findByText(/could not open pdf/i, {}, { timeout: 4000 })).toBeTruthy();
    expect(
      screen.getByText(/was not found in browser storage/i)
    ).toBeTruthy();
  });
});

describe('Admin page MCQ creation and approval', () => {
  it('creates a pending MCQ, approves it, and hides rejected questions', async () => {
    renderWithRouter(<AdminPage />);
    await screen.findByRole('heading', { name: /admin content console/i });

    const prompt = 'Which city hosts the Secretariat of SAARC?';
    fireEvent.change(screen.getByLabelText(/^subject$/i, { selector: '#mcq-subject' }), {
      target: { value: 'Current Affairs' },
    });
    fireEvent.change(screen.getByLabelText(/question prompt/i), {
      target: { value: prompt },
    });
    const optionValues = ['Kathmandu', 'Islamabad', 'Colombo', 'Dhaka'];
    optionValues.forEach((value, idx) => {
      fireEvent.change(screen.getByLabelText(new RegExp(`option ${'ABCD'[idx]}`, 'i'), {
        selector: `#mcq-option-${idx}`,
      }), { target: { value } });
    });
    fireEvent.change(screen.getByLabelText(/correct option/i), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /add pending mcq/i }));

    expect(
      await screen.findByText(/pending mcq created/i, {}, { timeout: 3000 })
    ).toBeTruthy();
    expect(await screen.findByText(prompt)).toBeTruthy();
    expect(getApprovedMcqs()).toHaveLength(0);

    // New item is first in the list, so its Approve button is the first one
    fireEvent.click(screen.getAllByRole('button', { name: /^approve$/i })[0]);
    await waitFor(() => {
      const approved = getApprovedMcqs();
      expect(approved).toHaveLength(1);
      expect(approved[0].prompt).toBe(prompt);
    });
    expect(
      await screen.findByText(/approved — live for students/i, {}, { timeout: 3000 })
    ).toBeTruthy();

    const curriculum = await getCurriculum();
    const quizPrompts = curriculum.data.flatMap((subject) =>
      subject.topics.flatMap((topic) =>
        topic.lessons.flatMap((lesson) => lesson.quiz.map((q) => q.prompt))
      )
    );
    expect(quizPrompts).toContain(prompt);

    // Reject the first still-pending seeded question
    fireEvent.click(screen.getAllByRole('button', { name: /^reject$/i })[0]);
    await waitFor(
      () => {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.adminMcqs));
        expect(stored.some((m) => m.status === 'rejected')).toBe(true);
      },
      { timeout: 3000 }
    );
    const approvedAfterReject = getApprovedMcqs();
    expect(approvedAfterReject.map((m) => m.prompt)).toEqual([prompt]);

    const curriculumAfter = await getCurriculum();
    const quizPromptsAfter = curriculumAfter.data.flatMap((subject) =>
      subject.topics.flatMap((topic) =>
        topic.lessons.flatMap((lesson) => lesson.quiz.map((q) => q.prompt))
      )
    );
    expect(quizPromptsAfter).not.toContain(
      'Which article of the 1973 Constitution establishes the Council of Common Interests (CCI)?'
    );
  });

  it('shows validation errors from the create form', async () => {
    renderWithRouter(<AdminPage />);
    await screen.findByRole('heading', { name: /admin content console/i });
    fireEvent.click(screen.getByRole('button', { name: /add pending mcq/i }));
    const alert = await screen.findByText(/enter the question prompt/i, {}, { timeout: 3000 });
    expect(alert).toBeTruthy();
    expect(getApprovedMcqs()).toHaveLength(0);
  });
});
