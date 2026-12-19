import { COMPULSORY_SUBJECTS, OPTIONAL_GROUPS } from '../config/fpscSubjects';
import { apiRequest, apiUpload } from './apiClient';
import { getAuthToken } from './authService';

export const MAX_PDF_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_LABEL = '5 MB';

const ALL_SUBJECTS = [
  ...COMPULSORY_SUBJECTS.map((subject) => ({
    ...subject,
    category: 'compulsory',
    code: subject.code || 'CE',
  })),
  ...OPTIONAL_GROUPS.flatMap((group, groupIndex) =>
    group.subjects.map((subject, subjectIndex) => ({
      ...subject,
      category: 'optional',
      code: `OP-${String(groupIndex + 1).padStart(2, '0')}-${String(subjectIndex + 1).padStart(2, '0')}`,
      groupId: group.id,
    }))
  ),
];

export const ADMIN_SUBJECTS = ALL_SUBJECTS.map((subject) => subject.title);

export const ADMIN_YEARS = ['2026', '2025', '2024', '2023', '2022', '2021'];

export const PAPER_CODES_BY_SUBJECT = Object.fromEntries(
  ALL_SUBJECTS.map((subject) => [subject.title, subject.code])
);

export const ADMIN_MCQ_TO_GRAND_SUBJECT = Object.fromEntries(
  ALL_SUBJECTS.map((subject) => [subject.title, subject.id])
);

const GENERAL_ABILITIES_SUBJECTS = new Set([
  'General Science & Ability',
  'Physics',
  'Chemistry',
  'Applied Mathematics',
  'Pure Mathematics',
  'Statistics',
  'Geology',
  'Computer Science',
  'Environmental Science',
  'Botany',
  'Zoology',
  'Agriculture & Forestry',
  'Gender Studies',
]);

const ENGLISH_SUBJECTS = new Set([
  'English Essay',
  'English Precis & Composition',
  'English Literature',
]);

const ISLAMIC_SUBJECTS = new Set([
  'Islamic Studies / Ethics',
  'Islamic History & Culture',
  'Muslim Law & Jurisprudence',
  'Arabic',
  'Persian',
]);

const URDU_SUBJECTS = new Set([
  'Urdu Literature',
  'Punjabi',
  'Sindhi',
  'Pashto',
  'Balochi',
]);

function mptSectionForSubject(subject) {
  if (ENGLISH_SUBJECTS.has(subject)) return 'english';
  if (GENERAL_ABILITIES_SUBJECTS.has(subject)) return 'general-abilities';
  if (ISLAMIC_SUBJECTS.has(subject)) return 'islamic-studies';
  if (URDU_SUBJECTS.has(subject)) return 'urdu';
  return 'general-knowledge';
}

export const ADMIN_MCQ_TO_MPT_SECTION = Object.fromEntries(
  ADMIN_SUBJECTS.map((subject) => [subject, mptSectionForSubject(subject)])
);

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

async function authorizedAdminContent(token) {
  const response = await apiRequest('/api/admin/content', { token });
  return {
    pdfs: Array.isArray(response?.pdfs) ? response.pdfs : [],
    mcqs: Array.isArray(response?.mcqs) ? response.mcqs : [],
  };
}

export async function getAdminData() {
  const token = await getAuthToken();
  const content = await authorizedAdminContent(token);
  return { data: content, fetchedAt: new Date().toISOString() };
}

export async function uploadPastPaperPdf({ file, subject, year, title, onProgress = () => {} }) {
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

  const formData = new FormData();
  formData.append('file', file, file.name || 'paper.pdf');
  formData.append('title', cleanTitle);
  formData.append('subject', subject);
  formData.append('year', yearStr);

  const token = await getAuthToken();
  onProgress(10);
  onProgress(35);
  const created = await apiUpload('/api/admin/past-papers', { formData, token });
  onProgress(80);
  const content = await authorizedAdminContent(token);
  onProgress(100);

  return {
    data: content.pdfs,
    created,
    fetchedAt: new Date().toISOString(),
  };
}

export async function createPendingMcq({ subject, year, prompt, options, correctIndex }) {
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

  const token = await getAuthToken();
  await apiRequest('/api/admin/mcqs', {
    method: 'POST',
    token,
    body: {
      subject,
      year: yearStr,
      prompt: cleanPrompt,
      options: cleanOptions,
      correctIndex: idx,
    },
  });
  const content = await authorizedAdminContent(token);
  return { data: content.mcqs, fetchedAt: new Date().toISOString() };
}

export async function reviewPendingMcq(mcqId, decision) {
  if (decision !== 'approved' && decision !== 'rejected') {
    throw new Error('Decision must be approved or rejected.');
  }
  if (!mcqId) {
    throw new Error('That MCQ could not be found.');
  }
  const token = await getAuthToken();
  await apiRequest(`/api/admin/mcqs/${encodeURIComponent(mcqId)}`, {
    method: 'PATCH',
    token,
    body: { decision },
  });
  const content = await authorizedAdminContent(token);
  return { data: content.mcqs, fetchedAt: new Date().toISOString() };
}
