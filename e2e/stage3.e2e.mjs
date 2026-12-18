import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BACKEND = path.join(ROOT, 'backend');
const PYTHON = path.join(BACKEND, '.venv', 'Scripts', process.platform === 'win32' ? 'python.exe' : 'python');
const FIREBASE_CLI = path.join(ROOT, 'node_modules', 'firebase-tools', 'lib', 'bin', 'firebase.js');

const E2E_PROJECT_ID = 'demo-css-rehbar-e2e';
const E2E_DB = 'css_rehbar_test';
const E2E_PASSWORD = 'E2ePass123!';
const AUTH_EMULATOR_PORT = 9199;
const AUTH_EMULATOR_URL = `http://127.0.0.1:${AUTH_EMULATOR_PORT}`;
const BACKEND_PORT = 8010;
const API_BASE = `http://127.0.0.1:${BACKEND_PORT}`;
const VITE_PORT = 5200;
const FAILURES_DIR = path.join(ROOT, 'e2e', 'failures');

const VALID_OPTIONAL_IDS = [
  'international-relations',
  'public-administration',
  'history-usa',
  'gender-studies',
  'constitutional-law',
];
const PA_TOPIC = 'Constitutional Evolution & 1973 Constitution';
const PA_LESSON = 'From Objectives Resolution (1949) to the 1973 Constitution';
const PA_WRONG_PROMPT =
  'Which constitutional document introduced a bicameral legislature in Pakistan?';

const ANSI_RE = /\x1b\[[0-9;]*m/g;

function stripAnsi(text) {
  return String(text || '').replace(ANSI_RE, '');
}

function setEnv(env, key, value) {
  for (const existing of Object.keys(env)) {
    if (existing.toLowerCase() === key.toLowerCase()) delete env[existing];
  }
  env[key] = value;
}

function runStamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('No installed Chrome/Edge browser found. Set CHROME_PATH.');
}

function findJava() {
  const candidates = [];
  if (process.env.JAVA_HOME) {
    candidates.push(path.join(process.env.JAVA_HOME, 'bin', 'java.exe'));
  }
  if (process.env.LOCALAPPDATA) {
    candidates.push(
      path.join(process.env.LOCALAPPDATA, 'css-rehbar-e2e-tools', 'jre', 'bin', 'java.exe')
    );
  }
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const binDir = path.dirname(candidate);
      return { javaExe: candidate, javaHome: path.dirname(binDir), binDir };
    }
  }
  const probe = spawnSync('java', ['-version'], { encoding: 'utf8' });
  if (probe.status === 0) {
    return { javaExe: 'java', javaHome: null, binDir: null };
  }
  throw new Error(
    'Firebase Auth Emulator needs Java 11+ (Java 21 recommended). Install a JRE/JDK, set JAVA_HOME, or place a portable JRE at %LOCALAPPDATA%\\css-rehbar-e2e-tools\\jre.'
  );
}

function captureOutput(child, prefix, logs) {
  const onData = (chunk) => {
    const text = stripAnsi(chunk.toString());
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      logs.push(line.trim());
      if (logs.length > 120) logs.shift();
    }
  };
  child.stdout?.on('data', onData);
  child.stderr?.on('data', onData);
  child.on('exit', (code, signal) => {
    if (code && code !== 0) {
      logs.push(`[${prefix}] exited with code=${code} signal=${signal || ''}`);
    }
  });
}

async function waitForHttp(url, { timeoutMs = 90000, label = url, processRef = null, logs = [] } = {}) {
  const started = Date.now();
  let lastError = '';
  while (Date.now() - started < timeoutMs) {
    if (processRef && processRef.exitCode !== null) {
      throw new Error(`${label} exited early (code ${processRef.exitCode}).\n${logs.slice(-30).join('\n')}`);
    }
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2500) });
      if (response.ok) return response;
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error?.message || String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`Timed out waiting for ${label} (${lastError}).\n${logs.slice(-30).join('\n')}`);
}

function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

function makePythonEnv(java) {
  const env = { ...process.env };
  setEnv(env, 'CSS_REHBAR_E2E', '1');
  setEnv(env, 'ENVIRONMENT', 'test');
  setEnv(env, 'MONGODB_DB_NAME', E2E_DB);
  setEnv(env, 'FIREBASE_PROJECT_ID', E2E_PROJECT_ID);
  setEnv(env, 'FIREBASE_AUTH_EMULATOR_HOST', `127.0.0.1:${AUTH_EMULATOR_PORT}`);
  setEnv(env, 'GOOGLE_APPLICATION_CREDENTIALS', '');
  setEnv(env, 'FIREBASE_SERVICE_ACCOUNT_JSON', '');
  setEnv(env, 'CORS_ORIGINS', `http://127.0.0.1:${VITE_PORT},http://localhost:${VITE_PORT}`);
  setEnv(env, 'RATE_LIMIT_ENABLED', 'false');
  setEnv(env, 'PYTHONUNBUFFERED', '1');
  if (java.javaHome) setEnv(env, 'JAVA_HOME', java.javaHome);
  if (java.binDir) {
    const currentPath = env.PATH || env.Path || '';
    setEnv(env, 'PATH', `${java.binDir}${path.delimiter}${currentPath}`);
  }
  return env;
}

function runPythonStep(pyEnv, args, label) {
  const result = spawnSync(PYTHON, args, {
    cwd: BACKEND,
    env: pyEnv,
    encoding: 'utf8',
    timeout: 120000,
  });
  if (result.status !== 0) {
    throw new Error(
      `Python step "${label}" failed (code ${result.status}).\nstdout: ${result.stdout}\nstderr: ${result.stderr}`
    );
  }
  const lines = result.stdout.trim().split(/\r?\n/);
  const jsonLine = lines.reverse().find((line) => line.trim().startsWith('{'));
  if (!jsonLine) throw new Error(`Python step "${label}" returned no JSON: ${result.stdout}`);
  return JSON.parse(jsonLine);
}

async function main() {
  const stamp = runStamp();
  fs.mkdirSync(FAILURES_DIR, { recursive: true });

  let emulator = null;
  let backend = null;
  let viteServer = null;
  let browser = null;
  const emulatorLogs = [];
  const backendLogs = [];
  const results = [];
  let failureCount = 0;

  try {
    const java = findJava();

    if (!fs.existsSync(FIREBASE_CLI)) {
      throw new Error('firebase-tools is missing. Run npm install before npm run test:e2e.');
    }
    if (!fs.existsSync(PYTHON)) {
      throw new Error('Backend virtualenv not found at backend/.venv/Scripts/python.exe.');
    }

    console.log('Starting isolated Firebase Auth Emulator (demo project, test users only)...');
    const emulatorEnv = { ...process.env };
    if (java.javaHome) setEnv(emulatorEnv, 'JAVA_HOME', java.javaHome);
    if (java.binDir) {
      const currentPath = emulatorEnv.PATH || emulatorEnv.Path || '';
      setEnv(emulatorEnv, 'PATH', `${java.binDir}${path.delimiter}${currentPath}`);
    }
    emulator = spawn(
      process.execPath,
      [
        FIREBASE_CLI,
        'emulators:start',
        '--only',
        'auth',
        '--project',
        E2E_PROJECT_ID,
        '--config',
        path.join('e2e', 'firebase.e2e.json'),
      ],
      { cwd: ROOT, env: emulatorEnv, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    captureOutput(emulator, 'emulator', emulatorLogs);
    await waitForHttp(`${AUTH_EMULATOR_URL}/`, {
      timeoutMs: 120000,
      label: 'Firebase Auth Emulator',
      processRef: emulator,
      logs: emulatorLogs,
    });
    console.log('Auth Emulator ready.');

    const pyEnv = makePythonEnv(java);
    const preflight = runPythonStep(pyEnv, ['-m', 'scripts.e2e_test_db', 'preflight'], 'preflight');
    assert.equal(preflight.safe, true);
    assert.equal(preflight.database, E2E_DB);
    assert.equal(preflight.environment, 'test');
    assert.equal(preflight.firebaseProject, E2E_PROJECT_ID);
    assert.equal(preflight.serviceAccountConfigured, false);
    console.log(
      `Safety preflight passed: database=${preflight.database}, project=${preflight.firebaseProject}, emulator=${preflight.authEmulator}, serviceAccount=false.`
    );

    const reset = runPythonStep(pyEnv, ['-m', 'scripts.e2e_test_db', 'reset'], 'reset test database');
    assert.equal(reset.database, E2E_DB);
    assert.equal(reset.seeded.subjects, 3);
    console.log(`Test database reset and seeded: ${reset.database} (${reset.seeded.subjects} subjects).`);

    const created = runPythonStep(pyEnv, ['-m', 'scripts.e2e_test_db', 'users'], 'create test users');
    assert.equal(created.users.length, 4);
    const users = Object.fromEntries(created.users.map((user) => [user.key, user]));
    assert.equal(users.unverified.emailVerified, false);
    console.log('Test users created: studentA, studentB, unverified, admin.');

    backend = spawn(
      PYTHON,
      ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', String(BACKEND_PORT)],
      { cwd: BACKEND, env: pyEnv, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    captureOutput(backend, 'backend', backendLogs);
    await waitForHttp(`${API_BASE}/api/health`, {
      timeoutMs: 60000,
      label: 'FastAPI backend',
      processRef: backend,
      logs: backendLogs,
    });
    console.log('Backend ready.');

    process.env.VITE_API_BASE_URL = API_BASE;
    process.env.VITE_FIREBASE_API_KEY = 'demo-css-rehbar-e2e-key';
    process.env.VITE_FIREBASE_AUTH_DOMAIN = `${E2E_PROJECT_ID}.firebaseapp.com`;
    process.env.VITE_FIREBASE_PROJECT_ID = E2E_PROJECT_ID;
    process.env.VITE_FIREBASE_STORAGE_BUCKET = `${E2E_PROJECT_ID}.appspot.com`;
    process.env.VITE_FIREBASE_MESSAGING_SENDER_ID = '000000000000';
    process.env.VITE_FIREBASE_APP_ID = '1:000000000000:web:e2e000';
    process.env.VITE_FIREBASE_AUTH_EMULATOR_HOST = AUTH_EMULATOR_URL;

    viteServer = await createServer({
      root: ROOT,
      logLevel: 'error',
      server: { host: '127.0.0.1', port: VITE_PORT, strictPort: true },
    });
    await viteServer.listen();
    const baseUrl =
      viteServer.resolvedUrls?.local?.find((url) => url.includes(`:${VITE_PORT}`)) ||
      viteServer.resolvedUrls?.local?.[0] ||
      `http://127.0.0.1:${VITE_PORT}/`;
    console.log(`Frontend dev server ready at ${baseUrl}`);

    browser = await chromium.launch({ executablePath: findBrowser(), headless: true });

    const warmContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await warmContext.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) => route.abort());
    const warmPage = await warmContext.newPage();
    await warmPage.goto(`${baseUrl}login`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await warmPage.getByRole('heading', { name: /log in to css rehbar/i }).waitFor({ timeout: 120000 });
    await warmContext.close();
    console.log('Frontend cold compile warm-up complete.');

    const runState = {};
    let activeContexts = [];
    let activePages = [];

    async function openContext(label) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await context.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) => route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      page.setDefaultNavigationTimeout(60000);
      const entry = { label, page, context, pageErrors: [] };
      page.on('pageerror', (error) => entry.pageErrors.push(error.message));
      activeContexts.push(context);
      activePages.push(entry);
      return entry;
    }

    async function closeActiveContexts() {
      for (const context of activeContexts) {
        await context.close().catch(() => {});
      }
      activeContexts = [];
      activePages = [];
    }

    async function login(page, user, { expect = 'profile' } = {}) {
      await page.goto(`${baseUrl}login`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: /log in to css rehbar/i }).waitFor();
      await page.getByLabel('Email address').fill(user.email);
      await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
      await page.getByRole('button', { name: 'Log in', exact: true }).click();
      if (expect === 'verify') {
        await page.waitForFunction(() => window.location.pathname === '/verify-email', null, {
          timeout: 25000,
        });
        await page.getByRole('heading', { name: /verify your email address/i }).waitFor();
      } else {
        await page.waitForFunction(() => window.location.pathname === '/profile', null, {
          timeout: 25000,
        });
        await page.getByRole('heading', { name: /candidate profile/i }).waitFor();
      }
    }

    async function openPrepare(page) {
      await page.goto(`${baseUrl}prepare`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('tab', { name: /Dashboard/i }).waitFor({ timeout: 20000 });
    }

    async function getToken(page) {
      return page.evaluate(async () => {
        const auth = await import('/src/services/authService.js');
        return auth.getAuthToken();
      });
    }

    async function api(pathname, { method = 'GET', token, body } = {}) {
      const headers = { Accept: 'application/json' };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (token) headers.Authorization = `Bearer ${token}`;
      const response = await fetch(`${API_BASE}${pathname}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const text = await response.text();
      let json = null;
      if (text) {
        try {
          json = JSON.parse(text);
        } catch {
          json = null;
        }
      }
      return { status: response.status, json };
    }

    async function runTest(name, fn) {
      activeContexts = [];
      activePages = [];
      let failedError = null;
      try {
        await fn();
        const pageErrors = activePages.flatMap((entry) =>
          entry.pageErrors.map((message) => `${entry.label}: ${message}`)
        );
        if (pageErrors.length) {
          throw new Error(`Uncaught page errors: ${pageErrors.join(' | ')}`);
        }
        results.push({ name, ok: true });
        console.log(`PASS  ${name}`);
      } catch (error) {
        failedError = error;
        failureCount += 1;
        results.push({ name, ok: false, error: error.message });
        console.error(`FAIL  ${name}`);
        console.error(`      ${error.message}`);
        const slug = slugify(name);
        for (const entry of activePages) {
          if (entry.page.isClosed()) continue;
          const file = path.join(
            FAILURES_DIR,
            `${stamp}-${String(results.length).padStart(2, '0')}-${slug}--${slugify(entry.label)}.png`
          );
          try {
            await entry.page.screenshot({ path: file, fullPage: true });
            console.error(`      screenshot: ${file}`);
          } catch (shotError) {
            console.error(`      could not save screenshot: ${shotError.message}`);
          }
        }
      } finally {
        await closeActiveContexts();
      }
      return failedError;
    }

    await runTest('curriculum loads from MongoDB', async () => {
      const { page } = await openContext('studentA');
      await login(page, users.studentA);
      await openPrepare(page);

      const responsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/curriculum') && response.request().method() === 'GET'
      );
      await page.getByRole('tab', { name: /Subjects & Lessons/i }).click();
      const response = await responsePromise;
      assert.equal(response.status(), 200);
      const payload = await response.json();
      const subjectIds = payload.subjects.map((subject) => subject.id).sort();
      assert.deepEqual(subjectIds, ['english-precis', 'general-science-ability', 'pakistan-affairs']);

      await page.getByRole('heading', { name: /Pakistan Affairs — Topics/i }).waitFor();
      await page.getByText(PA_TOPIC, { exact: true }).waitFor();
      assert.equal(
        await page.getByRole('complementary', { name: 'Subjects' }).getByRole('button').count(),
        3
      );
      const localKeys = await page.evaluate(() => Object.keys(localStorage));
      assert.equal(
        localKeys.some((key) => /curriculum/i.test(key)),
        false,
        `Unexpected local curriculum storage: ${localKeys.join(', ')}`
      );
    });

    await runTest('valid and invalid optional subject selections', async () => {
      const { page } = await openContext('studentA');
      await login(page, users.studentA);
      await openPrepare(page);

      await page.getByRole('heading', { name: 'Choose your CSS subjects' }).waitFor();

      const group = (name) => page.getByRole('group', { name });
      await group('Group I').getByRole('button', { name: /International Relations/ }).click();
      await page.getByRole('button', { name: /Save & Continue/i }).click();
      await page.getByRole('alert').filter({ hasText: /exactly 600 marks/i }).waitFor();
      await page.getByRole('heading', { name: 'Choose your CSS subjects' }).waitFor();

      const token = await getToken(page);
      const invalid = await api('/api/study-plan/subjects', {
        method: 'PUT',
        token,
        body: { selectedOptionalIds: ['international-relations', 'economics'] },
      });
      assert.equal(invalid.status, 422);
      assert.equal(invalid.json?.error?.code, 'INVALID_SUBJECT_SELECTION');
      assert.equal(invalid.json?.error?.details?.marks, 400);
      assert.ok(Array.isArray(invalid.json?.error?.details?.errors));
      const afterInvalid = await api('/api/study-plan', { token });
      assert.deepEqual(afterInvalid.json?.selectedOptionalIds, []);

      async function ensureSelected(groupName, title) {
        const button = page
          .getByRole('group', { name: groupName })
          .getByRole('button', { name: new RegExp(title) });
        if ((await button.getAttribute('aria-pressed')) !== 'true') {
          await button.click();
        }
        assert.equal(await button.getAttribute('aria-pressed'), 'true', `Select ${title}`);
      }
      await ensureSelected('Group I', 'International Relations');
      await ensureSelected('Group III', 'Public Administration');
      await ensureSelected('Group IV', 'History of USA');
      await ensureSelected('Group V', 'Gender Studies');
      await ensureSelected('Group VI', 'Constitutional Law');
      await page.getByText(/Selected optional marks: 600 of 600/i).waitFor();

      const saveResponse = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/study-plan/subjects') &&
          response.request().method() === 'PUT'
      );
      await page.getByRole('button', { name: /Save & Continue/i }).click();
      const saved = await saveResponse;
      assert.equal(saved.status(), 200);
      await page.getByRole('heading', { name: /Quick baseline level check/i }).waitFor();

      const plan = await api('/api/study-plan', { token });
      assert.deepEqual([...plan.json.selectedOptionalIds].sort(), [...VALID_OPTIONAL_IDS].sort());
      assert.equal(plan.json.onboardingStep, 'level-test');

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: /Quick baseline level check/i }).waitFor();
    });

    await runTest('level test, skip and refresh persistence', async () => {
      const { page } = await openContext('studentA');
      await login(page, users.studentA);
      await openPrepare(page);
      await page.getByRole('heading', { name: /Quick baseline level check/i }).waitFor();

      const answers = [
        ['lt-1', 1],
        ['lt-2', 0],
        ['lt-3', 1],
        ['lt-4', 0],
      ];
      for (const [questionId, optionIdx] of answers) {
        await page.locator(`input[name="${questionId}"]`).nth(optionIdx).check();
      }
      const submitResponse = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/study-plan/level-test') &&
          response.request().method() === 'POST'
      );
      await page.getByRole('button', { name: /Finish & Open Dashboard/i }).click();
      assert.equal((await submitResponse).status(), 200);
      await page.getByRole('heading', { name: /Your CSS Study Dashboard/i }).waitFor();
      await page.getByText('Baseline level: Strong Foundation (4/4)').waitFor();

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: /Your CSS Study Dashboard/i }).waitFor();
      await page.getByText('Baseline level: Strong Foundation (4/4)').waitFor();

      await page.getByRole('button', { name: 'Level Check', exact: true }).click();
      await page.getByRole('heading', { name: /Quick baseline level check/i }).waitFor();
      const skipResponse = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/study-plan/level-test') &&
          response.request().method() === 'POST'
      );
      await page.getByRole('button', { name: /Skip for now/i }).click();
      assert.equal((await skipResponse).status(), 200);
      await page.getByRole('heading', { name: /Your CSS Study Dashboard/i }).waitFor();
      await page
        .getByText('Baseline level check skipped — you can take it anytime.')
        .waitFor();

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: /Your CSS Study Dashboard/i }).waitFor();
      await page
        .getByText('Baseline level check skipped — you can take it anytime.')
        .waitFor();
    });

    await runTest('daily task and exam date persistence', async () => {
      const { page } = await openContext('studentA');
      await login(page, users.studentA);
      await openPrepare(page);
      await page.getByRole('heading', { name: /Your CSS Study Dashboard/i }).waitFor();

      const taskResponse = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/study-plan/daily-task') &&
          response.request().method() === 'PATCH'
      );
      await page.getByRole('button', { name: /Mark Today's Task Done/i }).click();
      assert.equal((await taskResponse).status(), 200);
      await page.getByRole('button', { name: /Marked Done \(Undo\)/i }).waitFor();

      const dateInput = page.getByLabel('Target exam date');
      const dateResponse = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/study-plan/target-exam-date') &&
          response.request().method() === 'PATCH'
      );
      await dateInput.fill('2028-03-01');
      assert.equal((await dateResponse).status(), 200);
      await page.waitForFunction(
        () => document.querySelector('input[type="date"]')?.value === '2028-03-01'
      );

      const token = await getToken(page);
      const plan = await api('/api/study-plan', { token });
      assert.equal(plan.json.todayTaskDone, true);
      assert.equal(plan.json.streakDays, 1);
      assert.equal(plan.json.targetExamDate, '2028-03-01');

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: /Your CSS Study Dashboard/i }).waitFor();
      await page.getByRole('button', { name: /Marked Done \(Undo\)/i }).waitFor();
      assert.equal(await page.getByLabel('Target exam date').inputValue(), '2028-03-01');
      await page.getByText('1 day', { exact: true }).waitFor();
    });

    await runTest('wrong quiz answer creates a mistake; bookmarks add and remove', async () => {
      const { page } = await openContext('studentA');
      await login(page, users.studentA);
      await openPrepare(page);

      await page.getByRole('tab', { name: /Subjects & Lessons/i }).click();
      await page.getByRole('heading', { name: /Pakistan Affairs — Topics/i }).waitFor();
      await page.getByRole('button', { name: /Open Topic/i }).first().click();
      await page.getByRole('heading', { name: PA_TOPIC }).waitFor();
      await page.getByRole('button', { name: 'Read Lesson', exact: true }).first().click();
      await page.getByRole('heading', { name: PA_LESSON }).waitFor();

      const bookmarkResponse = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/bookmarks') && response.request().method() === 'POST'
      );
      await page.getByRole('button', { name: 'Bookmark', exact: true }).click();
      assert.equal((await bookmarkResponse).status(), 200);
      await page.getByRole('button', { name: 'Bookmarked', exact: true }).waitFor();

      await page.getByRole('button', { name: /Take Lesson Quiz/i }).click();
      await page.getByText(PA_WRONG_PROMPT).waitFor();
      const mistakeResponse = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/mistakes') && response.request().method() === 'POST'
      );
      await page.getByRole('button', { name: '1956 Constitution', exact: true }).click();
      assert.equal((await mistakeResponse).status(), 200);
      await page.getByText(/Added to Mistake Notebook:/).waitFor();

      await page.getByRole('tab', { name: /Notebook & Bookmarks/i }).click();
      await page.getByRole('heading', { name: 'Mistake Notebook (1)' }).waitFor();
      await page.getByRole('heading', { name: 'Bookmarks (1)' }).waitFor();
      await page.getByText(PA_WRONG_PROMPT).waitFor();
      await page.getByRole('heading', { name: PA_LESSON, level: 3 }).waitFor();

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('tab', { name: /Notebook & Bookmarks/i }).waitFor();
      await page.getByRole('tab', { name: /Notebook & Bookmarks/i }).click();
      await page.getByRole('heading', { name: 'Mistake Notebook (1)' }).waitFor();
      await page.getByRole('heading', { name: 'Bookmarks (1)' }).waitFor();

      const removeBookmarkResponse = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/bookmarks') && response.request().method() === 'POST'
      );
      await page.getByRole('button', { name: /Remove bookmark/i }).click();
      assert.equal((await removeBookmarkResponse).status(), 200);
      await page.getByRole('heading', { name: 'Bookmarks (0)' }).waitFor();
      await page.getByText('No bookmarks yet').waitFor();
      await page.getByRole('heading', { name: 'Mistake Notebook (1)' }).waitFor();

      const token = await getToken(page);
      const mistakes = await api('/api/mistakes', { token });
      const bookmarks = await api('/api/bookmarks', { token });
      assert.equal(mistakes.json.mistakes.length, 1);
      assert.equal(mistakes.json.mistakes[0].questionId, 'pa-q1');
      assert.equal(bookmarks.json.bookmarks.length, 0);
      runState.mistakeId = mistakes.json.mistakes[0].id;
      runState.mistakePrompt = PA_WRONG_PROMPT;
    });

    await runTest('same account in a second browser context sees the same data', async () => {
      const { page } = await openContext('studentA-second-context');
      await login(page, users.studentA);
      await openPrepare(page);
      await page.getByRole('heading', { name: /Your CSS Study Dashboard/i }).waitFor();
      await page
        .getByText('Baseline level check skipped — you can take it anytime.')
        .waitFor();
      await page.getByRole('button', { name: /Marked Done \(Undo\)/i }).waitFor();
      assert.equal(await page.getByLabel('Target exam date').inputValue(), '2028-03-01');
      await page.getByRole('heading', { name: /Active Optional Papers \(600 \/ 600 marks\)/i }).waitFor();

      await page.getByRole('tab', { name: /Notebook & Bookmarks/i }).click();
      await page.getByRole('heading', { name: 'Mistake Notebook (1)' }).waitFor();
      await page.getByRole('heading', { name: 'Bookmarks (0)' }).waitFor();
      await page.getByText(runState.mistakePrompt).waitFor();
    });

    await runTest("student B cannot see student A's data", async () => {
      const { page } = await openContext('studentB');
      await login(page, users.studentB);
      await openPrepare(page);
      await page.getByRole('heading', { name: 'Choose your CSS subjects' }).waitFor();
      assert.equal(await page.getByText(runState.mistakePrompt).count(), 0);

      await page.getByRole('tab', { name: /Notebook & Bookmarks/i }).click();
      await page.getByRole('heading', { name: 'Mistake Notebook (0)' }).waitFor();
      await page.getByRole('heading', { name: 'Bookmarks (0)' }).waitFor();
      await page.getByText('No mistakes logged yet').waitFor();
      await page.getByText('No bookmarks yet').waitFor();
      assert.equal(await page.getByText(runState.mistakePrompt).count(), 0);

      const tokenB = await getToken(page);
      const planB = await api('/api/study-plan', { token: tokenB });
      assert.deepEqual(planB.json.selectedOptionalIds, []);
      assert.equal(planB.json.targetExamDate, '2027-02-15');
      assert.equal(planB.json.todayTaskDone, false);
      assert.equal(planB.json.levelTestResult, null);
      const mistakesB = await api('/api/mistakes', { token: tokenB });
      const bookmarksB = await api('/api/bookmarks', { token: tokenB });
      assert.deepEqual(mistakesB.json.mistakes, []);
      assert.deepEqual(bookmarksB.json.bookmarks, []);

      const crossDelete = await api(`/api/mistakes/${encodeURIComponent(runState.mistakeId)}`, {
        method: 'DELETE',
        token: tokenB,
      });
      assert.equal(crossDelete.status, 404);
      assert.equal(crossDelete.json?.error?.code, 'MISTAKE_NOT_FOUND');
      const stillEmpty = await api('/api/mistakes', { token: tokenB });
      assert.deepEqual(stillEmpty.json.mistakes, []);
    });

    await runTest('unverified user is redirected to verify-email', async () => {
      const { page } = await openContext('unverified');
      await login(page, users.unverified, { expect: 'verify' });
      assert.equal(new URL(page.url()).pathname, '/verify-email');
      await page.getByRole('heading', { name: /verify your email address/i }).waitFor();

      await page.goto(`${baseUrl}prepare`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.location.pathname === '/verify-email');
      await page.getByRole('heading', { name: /verify your email address/i }).waitFor();

      await page.goto(`${baseUrl}profile`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.location.pathname === '/verify-email');

      const token = await getToken(page);
      const plan = await api('/api/study-plan', { token });
      assert.equal(plan.status, 403);
      assert.equal(plan.json?.error?.code, 'EMAIL_NOT_VERIFIED');
    });

    await runTest('student cannot open /admin', async () => {
      const { page } = await openContext('studentB');
      await login(page, users.studentB);
      await page.goto(`${baseUrl}admin`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: 'Access Restricted' }).waitFor();
      assert.equal(await page.getByRole('heading', { name: 'Admin Content Console' }).count(), 0);
      assert.equal(await page.locator('[data-testid="pdf-dropzone"]').count(), 0);

      const token = await getToken(page);
      const adminPing = await api('/api/admin/ping', { token });
      assert.equal(adminPing.status, 403);
      assert.equal(adminPing.json?.error?.code, 'FORBIDDEN');
    });

    await runTest('admin test user can open /admin and pass admin API guard', async () => {
      const { page } = await openContext('admin');
      await login(page, users.admin);
      const adminLink = page.getByRole('link', { name: /Open Admin Console/i });
      await adminLink.waitFor();
      await adminLink.click();
      await page.waitForFunction(() => window.location.pathname === '/admin');
      await page.getByRole('heading', { name: 'Admin Content Console' }).waitFor();

      const token = await getToken(page);
      const adminPing = await api('/api/admin/ping', { token });
      assert.equal(adminPing.status, 200);
      assert.equal(adminPing.json?.role, 'admin');
    });
  } catch (error) {
    failureCount += 1;
    console.error(`E2E setup or runtime failure: ${error.stack || error.message}`);
  } finally {
    await browser?.close().catch(() => {});
    await viteServer?.close().catch(() => {});
    stopChild(backend);
    stopChild(emulator);
  }

  console.log('');
  for (const result of results) {
    console.log(`${result.ok ? 'PASS' : 'FAIL'}  ${result.name}${result.ok ? '' : ` — ${result.error}`}`);
  }
  const passed = results.filter((result) => result.ok).length;
  console.log('');
  console.log(`${passed}/${results.length} E2E tests passed${failureCount ? `, ${failureCount} failure(s)` : ''}.`);
  if (failureCount) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
