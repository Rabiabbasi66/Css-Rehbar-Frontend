import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const BROWSER_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean);

// Real Firebase Auth accounts are required for this browser flow. Create two verified
// accounts (one promoted with backend/scripts/admin_role.py) and a running backend first.
const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL,
  password: process.env.E2E_ADMIN_PASSWORD,
};
const STUDENT = {
  email: process.env.E2E_STUDENT_EMAIL,
  password: process.env.E2E_STUDENT_PASSWORD,
};

const PDF_TITLE = 'Pakistan Affairs Paper 2024';
const PDF_FILE_NAME = 'e2e-upload.pdf';

const APPROVED = {
  subject: 'Current Affairs',
  prompt: 'E2E APPROVED: Which city hosts the SAARC Secretariat?',
  options: ['Kathmandu', 'Islamabad', 'Colombo', 'Dhaka'],
  correctIndex: 0,
};
const REJECTED = {
  subject: 'Pakistan Affairs',
  prompt: 'E2E REJECTED: Which river is the longest in Pakistan?',
  options: ['Indus', 'Jhelum', 'Chenab', 'Ravi'],
  correctIndex: 0,
};

function findBrowser() {
  for (const candidate of BROWSER_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('No installed Chrome/Edge browser found. Set CHROME_PATH.');
}

function buildMinimalPdf(label) {
  const stream = `BT /F1 16 Tf 24 100 Td (${label}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 360 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xrefStart = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertNoAnswerLeak(payload, label) {
  const text = JSON.stringify(payload);
  assert(!text.includes('"correctIndex"'), `${label} leaked correctIndex`);
  assert(!text.includes('"mcqId"'), `${label} leaked mcqId`);
}

async function main() {
  if (!ADMIN.email || !ADMIN.password || !STUDENT.email || !STUDENT.password) {
    console.log(
      'SKIPPED: admin E2E needs real verified Firebase accounts and the backend running. Set E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD, E2E_STUDENT_EMAIL and E2E_STUDENT_PASSWORD.'
    );
    return;
  }
  const pdfBytes = buildMinimalPdf('CSS Rehbar E2E Past Paper');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'css-rehbar-e2e-'));
  const pdfPath = path.join(tempDir, PDF_FILE_NAME);
  fs.writeFileSync(pdfPath, pdfBytes);

  const server = await createServer({
    root: ROOT,
    logLevel: 'error',
    server: { port: 5199, strictPort: true },
  });
  await server.listen();
  const base = server.resolvedUrls?.local?.[0] || 'http://localhost:5199/';

  const browser = await chromium.launch({
    executablePath: findBrowser(),
    headless: true,
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  // Google Fonts can stall the window "load" event on restricted networks; abort them for deterministic runs.
  await context.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) => route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(12000);

  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  const passed = [];
  let failed = null;
  let currentStep = 'startup';
  let createdCounts = null;
  let rejectedCounts = null;

  const step = async (name, fn) => {
    currentStep = name;
    await fn();
    passed.push(name);
    console.log(`PASS  ${name}`);
  };

  async function login(user) {
    // Reset history state so a previous redirect (e.g. guest -> /login from /admin) cannot redirect this login.
    await page.goto('about:blank');
    await page.goto(`${base}login`);
    await page.getByLabel('Email address').fill(user.email);
    await page.getByLabel('Password', { exact: true }).fill(user.password);
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await page.waitForFunction(() => {
      const p = window.location.pathname;
      return p === '/profile' || p === '/admin';
    });
    if (new URL(page.url()).pathname === '/admin') {
      await page.getByRole('heading', { name: 'Admin Content Console' }).waitFor();
    } else {
      await page.getByRole('heading', { name: 'Candidate Profile' }).waitFor();
    }
  }

  async function logout() {
    await page.goto(`${base}profile`);
    await page.getByRole('button', { name: /Log out/i }).click();
    await page.waitForURL('**/login');
  }

  async function dropFile(name, mime, bytes) {
    const dataTransfer = await page.evaluateHandle(
      ({ name: fileName, mime: mimeType, bytes: byteArray }) => {
        const dt = new DataTransfer();
        dt.items.add(new File([new Uint8Array(byteArray)], fileName, { type: mimeType }));
        return dt;
      },
      { name, mime, bytes: Array.from(bytes) }
    );
    const dropzone = page.locator('[data-testid="pdf-dropzone"]');
    await dropzone.dispatchEvent('dragover', { dataTransfer });
    await dropzone.dispatchEvent('drop', { dataTransfer });
  }

  async function createMcq(mcq) {
    await page.locator('#mcq-subject').selectOption({ label: mcq.subject });
    await page.locator('#mcq-prompt').fill(mcq.prompt);
    for (let i = 0; i < 4; i += 1) {
      await page.locator(`#mcq-option-${i}`).fill(mcq.options[i]);
    }
    await page.locator('#mcq-correct').selectOption(String(mcq.correctIndex));
    await page.getByRole('button', { name: 'Add Pending MCQ' }).click();
    await page.getByText(mcq.prompt, { exact: true }).waitFor({ state: 'visible' });
  }

  function mcqItemFor(prompt) {
    return page.getByText(prompt, { exact: true }).locator('xpath=..');
  }

  async function readMcqCounts() {
    return page.evaluate(() => {
      const el = document.querySelector('[class*="queueSummary"]');
      const match = (el?.textContent || '').match(/Pending (\d+) • Approved (\d+) • Rejected (\d+)/);
      if (!match) throw new Error(`Could not read MCQ counts: ${el?.textContent || 'missing'}`);
      return { pending: Number(match[1]), approved: Number(match[2]), rejected: Number(match[3]) };
    });
  }

  async function waitForMcqCounts(expected) {
    await page.waitForFunction((exp) => {
      const el = document.querySelector('[class*="queueSummary"]');
      const text = el?.textContent || '';
      return (
        text.includes(`Pending ${exp.pending} • Approved ${exp.approved} • Rejected ${exp.rejected}`)
      );
    }, expected);
  }

  async function startServerExam(buttonPattern) {
    const startBtn = page.getByRole('button', { name: buttonPattern });
    await startBtn.waitFor({ state: 'visible' });
    const responsePromise = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/tests/attempts') &&
        response.request().method() === 'POST'
    );
    await startBtn.click();
    const response = await responsePromise;
    const status = response.status();
    const payload = await response.json();
    if (status === 200) {
      const prompt = page.locator('h2[class*="qPrompt"]');
      await prompt.waitFor({ state: 'visible' });
      return { started: true, status, payload, prompt };
    }
    assert.equal(
      status,
      409,
      `Unexpected exam start status ${status}: ${JSON.stringify(payload)}`
    );
    assert.equal(payload?.error?.code, 'INSUFFICIENT_APPROVED_QUESTIONS');
    await page.getByRole('heading', { name: /Approved Questions Needed/i }).waitFor();
    return { started: false, status, payload, prompt: null };
  }

  async function backToTests() {
    await page.getByRole('button', { name: 'Back to Tests' }).click();
    await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
  }

  async function unlockAll() {
    const unlock = page.getByRole('button', { name: 'Unlock All' });
    if (!(await unlock.count())) return;
    const responsePromise = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/tests/dev-override') &&
        response.request().method() === 'PUT'
    );
    await unlock.click();
    await responsePromise;
  }

  try {
    await step('Admin signs in with a verified admin account and reaches /admin', async () => {
      await login(ADMIN);
      const adminLink = page.getByRole('link', { name: /Open Admin Console/i });
      await adminLink.waitFor({ state: 'visible' });
      await adminLink.click();
      await page.waitForURL('**/admin');
      await page.getByRole('heading', { name: 'Admin Content Console' }).waitFor();
    });

    await step('Upload area shows dropzone copy, PDF-only accept, and size limit', async () => {
      const dropzone = page.locator('[data-testid="pdf-dropzone"]');
      const text = await dropzone.textContent();
      assert(/Drag and drop a PDF here/i.test(text), 'Dropzone title missing');
      assert(/PDF only/i.test(text), 'PDF-only hint missing');
      assert(/5 MB/i.test(text), 'Size limit hint missing');
      const accept = await page.locator('#pdf-file').getAttribute('accept');
      assert(accept === '.pdf,application/pdf', `Unexpected accept attr: ${accept}`);
    });

    await step('Rejects non-PDF and oversized files with visible errors', async () => {
      const fileInput = page.locator('#pdf-file');
      await fileInput.setInputFiles({
        name: 'notes.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('not a pdf'),
      });
      await page
        .locator('[role="alert"]')
        .filter({ hasText: 'Only PDF files are accepted.' })
        .waitFor();

      await fileInput.setInputFiles({
        name: 'huge.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.alloc(5 * 1024 * 1024 + 64),
      });
      const alert = page.locator('[role="alert"]').filter({ hasText: /too large/i });
      await alert.waitFor();
      const alertText = await alert.textContent();
      assert(/5 MB/.test(alertText), `Size-limit alert missing 5 MB: ${alertText}`);
      assert(
        (await page.locator('[data-testid="pdf-dropzone"]').getByRole('button', { name: /^Remove/ }).count()) === 0,
        'Invalid file should not render a selected-file chip'
      );
    });

    await step('Drag and drop handles invalid and valid PDF files', async () => {
      await dropFile('dropped.txt', 'text/plain', Buffer.from('hello'));
      await page
        .locator('[role="alert"]')
        .filter({ hasText: 'Only PDF files are accepted.' })
        .waitFor();

      await dropFile('dragged-paper.pdf', 'application/pdf', pdfBytes);
      const dropzone = page.locator('[data-testid="pdf-dropzone"]');
      await dropzone.getByText('dragged-paper.pdf').waitFor();
      const autoTitle = await page.getByLabel('Paper title').inputValue();
      assert(autoTitle === 'dragged-paper', `Auto title mismatch: ${autoTitle}`);

      await dropzone.getByRole('button', { name: /Remove dragged-paper\.pdf/i }).click();
      await dropzone.getByText('dragged-paper.pdf').waitFor({ state: 'detached' });
    });

    await step('Uploads PDF with progress and stores metadata + bytes on the backend server', async () => {
      await page.locator('#pdf-file').setInputFiles(pdfPath);
      await page.locator('[data-testid="pdf-dropzone"]').getByText(PDF_FILE_NAME).waitFor();
      await page.getByLabel('Paper title').fill(PDF_TITLE);
      await page.locator('#pdf-subject').selectOption({ label: 'Pakistan Affairs' });
      await page.locator('#pdf-year').selectOption({ label: '2024' });

      const progressPromise = page.waitForSelector('[role="progressbar"]', { timeout: 5000 });
      await page.getByRole('button', { name: /Tag & Upload PDF/i }).click();
      const bar = await progressPromise;
      const seenValues = new Set();
      seenValues.add(await bar.getAttribute('aria-valuenow'));
      for (let i = 0; i < 60; i += 1) {
        if (!(await bar.isVisible().catch(() => false))) break;
        const value = await bar.getAttribute('aria-valuenow').catch(() => null);
        if (value !== null) seenValues.add(value);
        await page.waitForTimeout(10);
      }
      const numericValues = [...seenValues].filter(Boolean).map(Number);
      assert(numericValues.length >= 1, 'No progress values observed');
      assert(
        numericValues.every((v) => v >= 0 && v <= 100),
        `Progress out of range: ${numericValues.join(', ')}`
      );
      console.log(`      progress values observed: ${numericValues.join(', ')}%`);

      const success = page
        .locator('[role="status"]')
        .filter({ hasText: 'was uploaded and is now listed in Past Papers' });
      await success.waitFor();
      const successText = await success.textContent();
      assert(successText.includes(PDF_TITLE), 'Success message missing title');
      assert(successText.includes('Pakistan Affairs, 2024'), 'Success message missing subject/year');
      await page.waitForSelector('[role="progressbar"]', { state: 'detached' });

      await page.getByText(/e2e-upload\.pdf • Pakistan Affairs • 2024/).waitFor();

      const stored = await page.evaluate(async (expectedTitle) => {
        const admin = await import('/src/services/adminService.js');
        const { toApiUrl } = await import('/src/services/apiClient.js');
        const res = await admin.getAdminData();
        const meta = res.data.pdfs.find((paper) => paper.title === expectedTitle) || null;
        let file = null;
        if (meta?.pdfUrl) {
          const response = await fetch(toApiUrl(meta.pdfUrl));
          const bytes = new Uint8Array(await response.arrayBuffer());
          file = {
            status: response.status,
            size: bytes.length,
            head: String.fromCharCode(...bytes.slice(0, 5)),
            contentType: response.headers.get('content-type'),
          };
        }
        return {
          meta,
          file,
          localMeta: localStorage.getItem('css_rehbar_admin_pdfs_v1'),
          indexedDbAvailable: typeof indexedDB !== 'undefined',
        };
      }, PDF_TITLE);
      assert(stored.meta, 'Uploaded PDF metadata missing from /api/admin/content');
      assert(stored.meta.fileName === PDF_FILE_NAME, 'Metadata fileName mismatch');
      assert(stored.meta.subject === 'Pakistan Affairs', 'Metadata subject mismatch');
      assert(stored.meta.year === 2024, 'Metadata year mismatch');
      assert(stored.meta.fileSize === pdfBytes.length, 'Metadata fileSize mismatch');
      assert(stored.meta.source === 'upload', 'Metadata source mismatch');
      assert(stored.file, 'Uploaded PDF bytes not reachable from backend pdfUrl');
      assert(stored.file.status === 200, `PDF file HTTP status: ${stored.file.status}`);
      assert(stored.file.size === pdfBytes.length, 'Stored PDF byte length mismatch');
      assert(stored.file.head === '%PDF-', `Stored bytes do not start with %PDF-: ${stored.file.head}`);
      assert(
        String(stored.file.contentType || '').includes('application/pdf'),
        `Stored PDF content-type mismatch: ${stored.file.contentType}`
      );
      assert(stored.localMeta === null, 'Uploaded PDF metadata leaked into localStorage');
    });

    await step('Uploaded paper survives refresh and appears in Past Papers under subject/year', async () => {
      await page.reload();
      await page.getByRole('heading', { name: 'Admin Content Console' }).waitFor();
      await page.getByText(PDF_TITLE).first().waitFor();

      await page.goto(`${base}prepare`);
      const tab = page.getByRole('tab', { name: /Past Papers/i });
      await tab.waitFor();
      await tab.click();

      const paperTitle = page.locator('h3').filter({ hasText: new RegExp(`^${PDF_TITLE}$`) });
      await paperTitle.waitFor({ state: 'visible' });

      await page.locator('#pp-subject').selectOption({ label: 'Current Affairs' });
      await paperTitle.waitFor({ state: 'detached' });

      await page.locator('#pp-subject').selectOption({ label: 'Pakistan Affairs' });
      await paperTitle.waitFor({ state: 'visible' });
      await page.locator('#pp-year').selectOption({ label: '2024' });
      await paperTitle.waitFor({ state: 'visible' });

      await page.locator('#pp-year').selectOption({ label: '2023' });
      await paperTitle.waitFor({ state: 'detached' });
      await page.locator('#pp-year').selectOption({ label: '2024' });
      await paperTitle.waitFor({ state: 'visible' });
    });

    await step('Opens uploaded paper in viewer with a backend PDF URL', async () => {
      const paperTitle = page.locator('h3').filter({ hasText: new RegExp(`^${PDF_TITLE}$`) });
      await paperTitle.locator('..').getByRole('button', { name: /Open PDF Viewer/i }).click();
      const iframe = page.locator(`iframe[title="${PDF_TITLE} PDF"]`);
      await iframe.waitFor({ state: 'visible' });
      const src = await iframe.getAttribute('src');
      // PDFs require a verified login, so the viewer uses an authenticated
      // blob object URL rather than a bare backend URL.
      assert(
        src && src.startsWith('blob:'),
        `Viewer src is not an authenticated blob URL: ${src}`
      );

      await page.getByText('PDF Viewer • Past Paper').waitFor();
      const download = page.getByRole('link', { name: /Download PDF/i });
      const href = await download.getAttribute('href');
      assert(
        href && href.startsWith('blob:'),
        `Download href is not a blob URL: ${href}`
      );
      const downloadName = await download.getAttribute('download');
      assert(downloadName === PDF_FILE_NAME, `Download name mismatch: ${downloadName}`);

      const fetched = await page.evaluate(async (url) => {
        const response = await fetch(url);
        const bytes = new Uint8Array(await response.arrayBuffer());
        return { size: bytes.length, head: String.fromCharCode(...bytes.slice(0, 5)) };
      }, src);
      assert(fetched.size === pdfBytes.length, 'Viewer PDF size mismatch');
      assert(fetched.head === '%PDF-', 'Viewer payload is not a PDF');
    });

    await step('Admin creates two pending MCQs and rejects one', async () => {
      await page.goto(`${base}admin`);
      await page.getByRole('heading', { name: 'Admin Content Console' }).waitFor();
      const before = await readMcqCounts();
      await createMcq(APPROVED);
      await createMcq(REJECTED);
      createdCounts = {
        pending: before.pending + 2,
        approved: before.approved,
        rejected: before.rejected,
      };
      await waitForMcqCounts(createdCounts);

      const rejectedItem = mcqItemFor(REJECTED.prompt);
      await rejectedItem.getByRole('button', { name: 'Reject', exact: true }).click();
      await rejectedItem.getByText('Rejected — hidden from students.').waitFor();
      rejectedCounts = {
        pending: createdCounts.pending - 1,
        approved: createdCounts.approved,
        rejected: createdCounts.rejected + 1,
      };
      await waitForMcqCounts(rejectedCounts);
    });

    await step('Student login is blocked from /admin and sees no admin actions', async () => {
      await logout();
      await login(STUDENT);
      assert(
        (await page.getByRole('link', { name: /Open Admin Console/i }).count()) === 0,
        'Student profile shows Open Admin Console link'
      );
      await page.getByText('Role: student').waitFor();

      await page.goto(`${base}admin`);
      await page.getByRole('heading', { name: 'Access Restricted' }).waitFor();
      assert(
        (await page.getByRole('heading', { name: 'Admin Content Console' }).count()) === 0,
        'Admin console rendered for student'
      );
      assert(
        (await page.locator('[data-testid="pdf-dropzone"]').count()) === 0,
        'Upload dropzone rendered for student'
      );
      assert(
        (await page.getByRole('button', { name: 'Add Pending MCQ' }).count()) === 0,
        'MCQ create form rendered for student'
      );
    });

    await step('Pending MCQs are hidden from student curriculum and MPT', async () => {
      await page.goto(`${base}prepare`);
      const tab = page.getByRole('tab', { name: /Subjects & Lessons/i });
      await tab.waitFor();
      await tab.click();
      const rail = page.getByRole('complementary', { name: 'Subjects' });
      await rail.waitFor();
      const railTexts = await rail.getByRole('button').allTextContents();
      assert(
        !railTexts.some((t) => /Current Affairs/i.test(t)),
        `Pending Current Affairs subject appeared in rail: ${railTexts.join(' | ')}`
      );
      const bodyText = await page.locator('body').innerText();
      assert(!bodyText.includes(APPROVED.prompt), 'Pending approved-candidate MCQ leaked into curriculum');
      assert(!bodyText.includes(REJECTED.prompt), 'Pending rejected-candidate MCQ leaked into curriculum');

      await page.goto(`${base}tests`);
      await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      await unlockAll();
      const started = await startServerExam(/Start 200-MCQ MPT/i);
      const pageText = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
      assert(!pageText.includes(APPROVED.prompt), 'Pending approved-candidate MCQ leaked into MPT');
      assert(!pageText.includes(REJECTED.prompt), 'Pending rejected-candidate MCQ leaked into MPT');
      if (started.started) {
        assert.equal(started.payload.attempt.questions.length, 200);
        assertNoAnswerLeak(started.payload, 'MPT pending-check response');
        assert(
          !JSON.stringify(started.payload).includes('E2E APPROVED'),
          'Pending MCQ appeared in MPT payload'
        );
        await page.getByRole('button', { name: 'Exit' }).click();
        await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      } else {
        assert(
          pageText.includes('Questions are never repeated to fill a paper'),
          'Shortage message missing from MPT error view'
        );
        await backToTests();
      }
    });

    await step('Student selects optional subjects totaling 600 marks and sees no pending MCQ in Grand Test', async () => {
      await page.goto(`${base}prepare`);
      await page.getByRole('heading', { name: 'Choose your CSS subjects' }).waitFor();
      for (const title of [
        'Economics',
        'Physics',
        'Business Administration',
        'History of Pakistan & India',
      ]) {
        const btn = page.getByRole('button', { name: new RegExp(title.replace('&', '\\&')) }).first();
        await btn.click();
        assert((await btn.getAttribute('aria-pressed')) === 'true', `Failed to select ${title}`);
      }
      await page.getByRole('button', { name: /Save & Continue/i }).click();
      await page.getByRole('button', { name: /Skip for now/i }).waitFor();
      await page.getByRole('button', { name: /Skip for now/i }).click();
      await page.getByRole('button', { name: /Skip for now/i }).waitFor({ state: 'detached' });

      await page.goto(`${base}tests`);
      await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      await unlockAll();
      const started = await startServerExam(/Start Grand Test/i);
      const pageText = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
      assert(!pageText.includes(APPROVED.prompt), 'Pending approved-candidate MCQ leaked into Grand Test');
      assert(!pageText.includes(REJECTED.prompt), 'Pending rejected-candidate MCQ leaked into Grand Test');
      if (started.started) {
        assert.equal(started.payload.attempt.questions.length, 100);
        assertNoAnswerLeak(started.payload, 'Grand Test pending-check response');
        assert(
          !JSON.stringify(started.payload).includes('E2E APPROVED'),
          'Pending MCQ appeared in Grand Test payload'
        );
        await page.getByRole('button', { name: 'Exit' }).click();
        await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      } else {
        assert(
          pageText.includes('Questions are never repeated to fill a paper'),
          'Shortage message missing from Grand Test error view'
        );
        await backToTests();
      }
    });

    await step('Admin approves the first MCQ; approved is live and rejected stays hidden', async () => {
      await logout();
      await login(ADMIN);
      await page.goto(`${base}admin`);
      await page.getByRole('heading', { name: 'Admin Content Console' }).waitFor();
      const approvedItem = mcqItemFor(APPROVED.prompt);
      await approvedItem.getByRole('button', { name: 'Approve', exact: true }).click();
      await approvedItem.getByText('Approved — live for students in quizzes and tests.').waitFor();
      await waitForMcqCounts({
        pending: rejectedCounts.pending - 1,
        approved: rejectedCounts.approved + 1,
        rejected: rejectedCounts.rejected,
      });

      await logout();
      await login(STUDENT);

      await page.goto(`${base}prepare`);
      const tab = page.getByRole('tab', { name: /Subjects & Lessons/i });
      await tab.waitFor();
      await tab.click();
      const rail = page.getByRole('complementary', { name: 'Subjects' });
      await rail.waitFor();
      await rail.getByRole('button', { name: /Current Affairs/i }).click();
      await page.getByRole('heading', { name: 'Approved Practice MCQs' }).waitFor();
      await page.getByRole('button', { name: /Open Topic/i }).click();
      await page.getByRole('button', { name: /Read Lesson/i }).click();
      await page.getByRole('button', { name: /Take Lesson Quiz/i }).click();
      await page.getByText(APPROVED.prompt).waitFor();
      let bodyText = await page.locator('body').innerText();
      assert(!bodyText.includes(REJECTED.prompt), 'Rejected MCQ leaked into curriculum quiz');

      await rail.getByRole('button', { name: /Pakistan Affairs/i }).click();
      await page.getByRole('heading', { name: /Pakistan Affairs — Topics/i }).waitFor();
      bodyText = await page.locator('body').innerText();
      assert(!bodyText.includes(REJECTED.prompt), 'Rejected MCQ leaked into Pakistan Affairs subject');
      assert(
        (await page.getByRole('heading', { name: 'Approved Practice MCQs' }).count()) === 0,
        'Rejected MCQ created an approved topic in Pakistan Affairs'
      );
    });

    await step('Server-built MPT and Grand Test hide rejected MCQs and answers', async () => {
      await page.goto(`${base}tests`);
      await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      await unlockAll();

      const mpt = await startServerExam(/Start 200-MCQ MPT|Resume MPT/i);
      if (mpt.started) {
        assert.equal(mpt.payload.attempt.questions.length, 200);
        assertNoAnswerLeak(mpt.payload, 'MPT response');
        const mptPayloadText = JSON.stringify(mpt.payload);
        assert(!mptPayloadText.includes('E2E REJECTED'), 'Rejected MCQ appeared in MPT');
        assert(
          !mptPayloadText.includes('"correctIndex"'),
          'Correct answer leaked in active MPT'
        );
        await page.getByRole('button', { name: 'Exit' }).click();
        await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      } else {
        await backToTests();
      }

      await unlockAll();
      const grand = await startServerExam(/Start Grand Test|Resume Grand Test/i);
      if (grand.started) {
        assert.equal(grand.payload.attempt.questions.length, 100);
        assertNoAnswerLeak(grand.payload, 'Grand Test response');
        const grandPayloadText = JSON.stringify(grand.payload);
        assert(!grandPayloadText.includes('E2E REJECTED'), 'Rejected MCQ appeared in Grand Test');
        await page.getByRole('button', { name: 'Exit' }).click();
        await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      } else {
        await backToTests();
      }
    });

    await step('Server test contract and curriculum exclude rejected MCQs', async () => {
      const scan = await page.evaluate(async () => {
        const library = await import('/src/services/studyLibraryService.js');
        const testService = await import('/src/services/testService.js');
        const curriculum = await library.getCurriculum();
        const overview = await testService.getTestsOverview();
        const curriculumPrompts = curriculum.data.flatMap((subject) =>
          subject.topics.flatMap((topic) =>
            topic.lessons.flatMap((lesson) => lesson.quiz.map((q) => q.prompt))
          )
        );
        return {
          curriculumPrompts,
          mptTotal: overview.data.config.mpt.totalQuestions,
          grandTotal: overview.data.config.grand.totalQuestions,
          mptPassMark: overview.data.config.mpt.passMark,
          negativeMarking: overview.data.config.mpt.negativeMarking,
          mockTestUnlockDays: overview.data.unlock.mockTestUnlockDays,
          grandTestUnlockDays: overview.data.unlock.grandTestUnlockDays,
        };
      });
      assert(scan.mptTotal === 200, `MPT total changed: ${scan.mptTotal}`);
      assert(scan.grandTotal === 100, `Grand total changed: ${scan.grandTotal}`);
      assert(scan.mptPassMark === 66, `MPT pass mark changed: ${scan.mptPassMark}`);
      assert(scan.negativeMarking === 0, `MPT negative marking changed: ${scan.negativeMarking}`);
      assert(scan.mockTestUnlockDays === 7, `Mock unlock days changed: ${scan.mockTestUnlockDays}`);
      assert(
        scan.grandTestUnlockDays === 90,
        `Grand unlock days changed: ${scan.grandTestUnlockDays}`
      );
      assert(
        scan.curriculumPrompts.includes(APPROVED.prompt),
        'Approved prompt missing in curriculum'
      );
      assert(
        !scan.curriculumPrompts.some((prompt) => prompt.includes('E2E REJECTED')),
        'Rejected prompt present in curriculum'
      );
    });

    await step('Guest is redirected away from /admin', async () => {
      await logout();
      await page.goto(`${base}admin`);
      await page.waitForURL('**/login');
      assert(
        (await page.getByRole('heading', { name: 'Admin Content Console' }).count()) === 0,
        'Admin console rendered for guest'
      );
    });

    await step('Admin page fits a 360px phone viewport and shows keyboard focus on upload area', async () => {
      await login(ADMIN);
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto(`${base}admin`);
      await page.getByRole('heading', { name: 'Admin Content Console' }).waitFor();

      const metrics = await page.evaluate(() => ({
        innerWidth: window.innerWidth,
        docScrollWidth: document.documentElement.scrollWidth,
        bodyScrollWidth: document.body.scrollWidth,
      }));
      assert(
        metrics.docScrollWidth <= metrics.innerWidth + 1 &&
          metrics.bodyScrollWidth <= metrics.innerWidth + 1,
        `Horizontal overflow at 360px: ${JSON.stringify(metrics)}`
      );

      for (const selector of [
        '[data-testid="pdf-dropzone"]',
        '#pdf-file',
        '#mcq-subject',
        '#mcq-prompt',
        '#mcq-option-0',
        '#mcq-correct',
      ]) {
        const locator =
          selector === '#pdf-file' ? page.locator('#pdf-file') : page.locator(selector);
        if (selector === '#pdf-file') continue;
        const box = await locator.boundingBox();
        assert(box, `Missing layout box for ${selector}`);
        assert(
          box.x >= 0 && box.x + box.width <= metrics.innerWidth + 1,
          `${selector} overflows 360px viewport: ${JSON.stringify(box)}`
        );
      }

      await page.locator('#pdf-file').focus();
      const outline = await page.locator('[data-testid="pdf-dropzone"]').evaluate((el) => {
        const cs = getComputedStyle(el);
        return { style: cs.outlineStyle, width: cs.outlineWidth };
      });
      assert(
        outline.style === 'solid' && parseFloat(outline.width) >= 2,
        `No visible focus indicator on dropzone: ${JSON.stringify(outline)}`
      );
      await page.setViewportSize({ width: 1280, height: 900 });
    });

    assert(pageErrors.length === 0, `Uncaught page errors: ${pageErrors.join(' | ')}`);
  } catch (err) {
    failed = { step: currentStep, message: err.message };
    try {
      await page.screenshot({ path: path.join(tempDir, 'failure.png') });
      console.error(`FAIL  ${currentStep}`);
      console.error(`      ${err.message}`);
      console.error(`      failure screenshot: ${path.join(tempDir, 'failure.png')}`);
      if (pageErrors.length) console.error(`      page errors: ${pageErrors.join(' | ')}`);
    } catch {
      console.error(`FAIL  ${currentStep}: ${err.message}`);
    }
  } finally {
    await browser.close().catch(() => {});
    await server.close().catch(() => {});
    if (!failed) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }

  console.log(`\n${passed.length} E2E checks passed${failed ? `, failed at: ${failed.step}` : ''}.`);
  if (failed) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
