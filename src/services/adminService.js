import { STORAGE_KEYS } from '../config/storageKeys';
import { getCurrentSessionUser, ROLES } from './authService';
import { simulateRequest } from './apiClient';
import { deletePdfFile, putPdfFile } from './pdfFileStore';

/**
 * SAMPLE ADMIN SERVICE — Replace with backend / Firebase Storage + Firestore APIs.
 * Backend must enforce `admin` role permissions on all endpoints.
 * PDF files are stored in IndexedDB (actual bytes); metadata is in localStorage.
 */

const ADMIN_PDFS_KEY = STORAGE_KEYS.adminPdfs;
const ADMIN_MCQS_KEY = STORAGE_KEYS.adminMcqs;

export const MAX_PDF_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_LABEL = '5 MB';

export const ADMIN_SUBJECTS = [
  'Pakistan Affairs',
  'Current Affairs',
  'English Precis & Composition',
  'General Science & Ability',
  'International Relations',
];

export const ADMIN_YEARS = ['2025', '2024', '2023', '2022', '2021'];

export const PAPER_CODES_BY_SUBJECT = {
  'Pakistan Affairs': 'CE-05',
  'Current Affairs': 'CE-04',
  'English Precis & Composition': 'CE-02',
  'General Science & Ability': 'CE-03',
  'International Relations': 'OP-I-01',
};

export const ADMIN_MCQ_TO_MPT_SECTION = {
  'Pakistan Affairs': 'general-knowledge',
  'Current Affairs': 'general-knowledge',
  'English Precis & Composition': 'english',
  'General Science & Ability': 'general-abilities',
  'International Relations': 'general-knowledge',
};

export const ADMIN_MCQ_TO_GRAND_SUBJECT = {
  'Pakistan Affairs': 'pakistan-affairs',
  'Current Affairs': 'current-affairs',
  'English Precis & Composition': 'english-precis',
  'General Science & Ability': 'general-science-ability',
  'International Relations': 'international-relations',
};

export const ADMIN_MCQ_TO_CURRICULUM_SUBJECT = {
  'Pakistan Affairs': 'pakistan-affairs',
  'English Precis & Composition': 'english-precis',
  'General Science & Ability': 'general-science-ability',
  'Current Affairs': null,
  'International Relations': null,
};

const DEFAULT_PENDING_MCQS = [
  {
    id: 'pend-1',
    subject: 'Pakistan Affairs',
    year: '2024',
    prompt: 'Which article of the 1973 Constitution establishes the Council of Common Interests (CCI)?',
    options: ['Article 153', 'Article 160', 'Article 175', 'Article 184'],
    correctIndex: 0,
    status: 'pending',
  },
  {
    id: 'pend-2',
    subject: 'Current Affairs',
    year: '2024',
    prompt: 'Which regional corridor links western China to Gwadar Port?',
    options: ['INSTC', 'CPEC', 'TRACECA', 'BIMSTEC'],
    correctIndex: 1,
    status: 'pending',
  },
  {
    id: 'pend-3',
    subject: 'English Precis & Composition',
    year: '2023',
    prompt: 'Choose the correct antonym for "MITIGATE":',
    options: ['Alleviate', 'Aggravate', 'Moderate', 'Pacify'],
    correctIndex: 1,
    status: 'pending',
  },
];

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
    return true;
  } catch {
    return false;
  }
}

function assertAdmin() {
  const user = getCurrentSessionUser();
  if (!user || user.role !== ROLES.ADMIN) {
    throw new Error('Admin access required for this action.');
  }
}

function readAllMcqs() {
  const stored = readJson(ADMIN_MCQS_KEY, null);
  return Array.isArray(stored) ? stored : DEFAULT_PENDING_MCQS;
}

function isUsableApprovedMcq(item) {
  return (
    item &&
    item.status === 'approved' &&
    typeof item.prompt === 'string' &&
    item.prompt.trim().length > 0 &&
    Array.isArray(item.options) &&
    item.options.length >= 2 &&
    item.options.every((opt) => typeof opt === 'string' && opt.trim().length > 0) &&
    Number.isInteger(item.correctIndex) &&
    item.correctIndex >= 0 &&
    item.correctIndex < item.options.length
  );
}

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function validatePdfFile(file) {
  if (!file) {
    return { valid: false, error: 'Choose a PDF file first.' };
  }
  const name = file.name || '';
  const type = (file.type || '').toLowerCase();
  const hasPdfExtension = /\.pdf$/i.test(name);
  const hasPdfType = type === 'application/pdf';

  if (!hasPdfExtension || (type && !hasPdfType)) {
    return { valid: false, error: 'Only PDF files are accepted.' };
  }
  if (!file.size) {
    return { valid: false, error: 'The selected PDF is empty.' };
  }
  if (file.size > MAX_PDF_BYTES) {
    return {
      valid: false,
      error: `PDF is too large (${formatFileSize(file.size)}). Maximum allowed size is ${MAX_PDF_LABEL}.`,
    };
  }
  return { valid: true, error: '' };
}

export async function getAdminData() {
  return simulateRequest(() => {
    assertAdmin();
    const pdfs = readJson(ADMIN_PDFS_KEY, []);
    return {
      pdfs: Array.isArray(pdfs) ? pdfs : [],
      mcqs: readAllMcqs(),
    };
  });
}

export async function uploadPastPaperPdf({ file, subject, year, title, onProgress = () => {} }) {
  assertAdmin();

  const fileCheck = validatePdfFile(file);
  if (!fileCheck.valid) {
    throw new Error(fileCheck.error);
  }
  if (!ADMIN_SUBJECTS.includes(subject)) {
    throw new Error('Choose a valid subject.');
  }
  const yearStr = String(year || '').trim();
  if (!/^\d{4}$/.test(yearStr)) {
    throw new Error('Choose a valid exam year.');
  }
  const cleanTitle = (title || '').trim();
  if (!cleanTitle) {
    throw new Error('Enter a paper title.');
  }

  onProgress(10);
  await new Promise((resolve) => setTimeout(resolve, 120));

  const id = `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  await putPdfFile(id, file);
  onProgress(65);
  await new Promise((resolve) => setTimeout(resolve, 120));

  const existing = readJson(ADMIN_PDFS_KEY, []);
  const entry = {
    id,
    fileName: file.name || `${id}.pdf`,
    title: cleanTitle,
    subject,
    year: Number(yearStr),
    paperCode: PAPER_CODES_BY_SUBJECT[subject] || 'CSS',
    fileSize: file.size,
    mimeType: 'application/pdf',
    source: 'upload',
    uploadedAt: new Date().toISOString(),
  };
  const updated = [entry, ...(Array.isArray(existing) ? existing : [])];
  if (!writeJson(ADMIN_PDFS_KEY, updated)) {
    try {
      await deletePdfFile(id);
    } catch {
      // Best-effort cleanup
    }
    throw new Error('Could not save paper details in browser storage.');
  }
  onProgress(100);

  return {
    data: updated,
    isSample: true,
    fetchedAt: new Date().toISOString(),
  };
}

export function getUploadedPastPapers() {
  const stored = readJson(ADMIN_PDFS_KEY, []);
  return Array.isArray(stored) ? stored : [];
}

export function getApprovedMcqs() {
  return readAllMcqs().filter(isUsableApprovedMcq).map((item) => ({
    ...item,
    options: item.options.map((opt) => opt.trim()),
  }));
}

export async function createPendingMcq({ subject, year, prompt, options, correctIndex }) {
  return simulateRequest(
    () => {
      assertAdmin();
      if (!ADMIN_SUBJECTS.includes(subject)) {
        throw new Error('Choose a valid subject.');
      }
      const yearStr = String(year || '').trim();
      if (!/^\d{4}$/.test(yearStr)) {
        throw new Error('Choose a valid exam year.');
      }
      const cleanPrompt = (prompt || '').trim();
      if (!cleanPrompt) {
        throw new Error('Enter the question prompt.');
      }
      const rawOptions = Array.isArray(options) ? options : [];
      if (rawOptions.length !== 4) {
        throw new Error('Provide exactly four answer options.');
      }
      const cleanOptions = rawOptions.map((opt) => String(opt || '').trim());
      if (cleanOptions.some((opt) => !opt)) {
        throw new Error('Fill in all four answer options.');
      }
      const idx = Number(correctIndex);
      if (!Number.isInteger(idx) || idx < 0 || idx >= cleanOptions.length) {
        throw new Error('Select which option is correct.');
      }

      const list = readAllMcqs();
      const entry = {
        id: `mcq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        subject,
        year: yearStr,
        prompt: cleanPrompt,
        options: cleanOptions,
        correctIndex: idx,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      const updated = [entry, ...list];
      if (!writeJson(ADMIN_MCQS_KEY, updated)) {
        throw new Error('Could not save the pending MCQ in browser storage.');
      }
      return updated;
    },
    { delayMs: 150 }
  );
}

export async function reviewPendingMcq(mcqId, decision) {
  return simulateRequest(
    () => {
      assertAdmin();
      if (decision !== 'approved' && decision !== 'rejected') {
        throw new Error('Decision must be approved or rejected.');
      }
      const list = readAllMcqs();
      if (!list.some((item) => item.id === mcqId)) {
        throw new Error('That MCQ could not be found.');
      }
      const updated = list.map((item) =>
        item.id === mcqId
          ? { ...item, status: decision, reviewedAt: new Date().toISOString() }
          : item
      );
      if (!writeJson(ADMIN_MCQS_KEY, updated)) {
        throw new Error('Could not update the MCQ status.');
      }
      return updated;
    },
    { delayMs: 120 }
  );
}
