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

function timerToSeconds(text) {
  const match = String(text || '').match(/(\d{2}):(\d{2}):(\d{2})/);
  if (!match) return -1;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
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
  setEnv(env, 'STORAGE_BACKEND', 'mongodb');
  setEnv(env, 'APP_MODE', 'personal');
  setEnv(
    env,
    'ALLOWED_EMAILS',
    [
      'student.a@e2e.css-rehbar.test',
      'student.b@e2e.css-rehbar.test',
      'unverified@e2e.css-rehbar.test',
      'admin@e2e.css-rehbar.test',
    ].join(',')
  );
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

    const seededPapers = runPythonStep(
      pyEnv,
      ['-m', 'scripts.e2e_test_db', 'seed-past-papers'],
      'seed past papers'
    );
    assert.equal(seededPapers.database, E2E_DB);
    assert.equal(seededPapers.inserted, 2);
    console.log('Past papers seeded: 2 (Pakistan Affairs + Economics, 2024).');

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

    async function waitForCondition(
      check,
      { timeoutMs = 15000, intervalMs = 200, label = 'condition' } = {}
    ) {
      const started = Date.now();
      let lastError = null;
      while (Date.now() - started < timeoutMs) {
        try {
          const value = await check();
          if (value) return value;
        } catch (error) {
          lastError = error;
        }
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
      }
      throw new Error(
        `Timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ''}`
      );
    }

    function assertNoAnswerLeak(payload, label) {
      const text = JSON.stringify(payload);
      assert(!text.includes('"correctIndex"'), `${label} leaked correctIndex`);
      assert(!text.includes('"mcqId"'), `${label} leaked mcqId`);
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

    const levelSeed = runPythonStep(
      pyEnv,
      ['-m', 'scripts.e2e_test_db', 'seed-level-test'],
      'seed level test MCQs'
    );
    assert.equal(levelSeed.database, E2E_DB);
    assert.equal(levelSeed.inserted, 4);
    console.log('Level test MCQs seeded: 4 approved questions.');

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

      const token = await getToken(page);
      const levelQuestions = await api('/api/study-plan/level-test', { token });
      assert.equal(levelQuestions.status, 200);
      assert.equal(levelQuestions.json.questions.length, 4);
      const answers = levelQuestions.json.questions.map((question) => [question.id, 0]);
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

    await runTest('past papers require auth; student library lists and opens PDFs', async () => {
      const anonList = await api('/api/past-papers');
      assert.equal(anonList.status, 401);
      const anonFile = await api('/api/past-papers/e2e-pp-pa-2024/file');
      assert.equal(anonFile.status, 401);

      const { page } = await openContext('studentA-past-papers');
      await login(page, users.studentA);
      await openPrepare(page);
      await page.getByRole('tab', { name: /Past Papers/i }).click();

      // Default "My subjects" filter: Pakistan Affairs (compulsory) shows;
      // Economics (not selected by studentA) is hidden.
      await page.getByRole('heading', { name: 'Pakistan Affairs 2024' }).waitFor();
      assert.equal(await page.getByText('Economics 2024').count(), 0);

      // Year filter narrows to 2024 (only seeded year anyway) and back.
      const yearSelect = page.getByLabel('Year');
      assert.equal(await yearSelect.inputValue(), 'All');
      await yearSelect.selectOption('2024');
      await page.getByRole('heading', { name: 'Pakistan Affairs 2024' }).waitFor();
      await yearSelect.selectOption('All');

      // "All subjects" reveals the Economics paper.
      await page.getByLabel('Subject').selectOption('All');
      await page.getByText('Economics 2024').waitFor();

      // Open the PDF viewer: authenticated blob fetch must succeed.
      await page
        .getByRole('button', { name: /Open PDF Viewer/i })
        .first()
        .click();
      await page.getByRole('link', { name: /Download PDF/i }).waitFor({ timeout: 20000 });
      const frame = page.locator('iframe[title*="PDF"]');
      assert.ok((await frame.count()) >= 1, 'PDF iframe missing');

      // Close the viewer, then the questions panel lists the extracted
      // questions with an honest "no answer" note (never an invented one).
      await page.getByRole('button', { name: /^Close$/i }).click();
      await page.getByRole('button', { name: /^Questions$/i }).first().click();
      await page
        .getByText('E2E question: Discuss the Ideology of Pakistan.')
        .waitFor();
      await page
        .getByText('E2E question: Which body frames the federal budget?')
        .waitFor();
      assert.ok((await page.getByText('Answer not available yet').count()) >= 2);

      // Switching back to "My subjects" hides the
      // Economics card again.
      await page.getByLabel('Subject').selectOption('mine');
      await page.getByRole('heading', { name: 'Pakistan Affairs 2024' }).waitFor();
      assert.equal(await page.getByText('Economics 2024').count(), 0);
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

    await runTest('server locks, personal dev override and clear shortage message', async () => {
      const { page } = await openContext('studentB');
      await login(page, users.studentB);
      await page.goto(`${baseUrl}tests`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      const tokenB = await getToken(page);

      const overviewBefore = await api('/api/tests/overview', { token: tokenB });
      assert.equal(overviewBefore.status, 200);
      const eligibility = overviewBefore.json.eligibility;
      assert.equal(eligibility.daysSinceJoined, 0);
      assert.equal(eligibility.mockTestUnlocked, false);
      assert.equal(eligibility.mockLockReason, 'signup');
      assert.equal(eligibility.grandTestUnlocked, false);
      assert.equal(eligibility.grandLockReason, 'signup');
      assert.equal(eligibility.devOverrideEnabled, true);
      assert.equal(eligibility.devOverride, 'auto');
      assert.equal(overviewBefore.json.config.mpt.totalQuestions, 200);
      assert.equal(overviewBefore.json.config.mpt.durationMinutes, 200);
      assert.equal(overviewBefore.json.config.mpt.passMark, 66);
      assert.equal(overviewBefore.json.config.mpt.negativeMarking, 0);
      assert.deepEqual(
        overviewBefore.json.config.mpt.sections.map((s) => [s.id, s.count]),
        [
          ['general-abilities', 60],
          ['english', 50],
          ['general-knowledge', 50],
          ['islamic-studies', 20],
          ['urdu', 20],
        ]
      );
      await page
        .getByText(/weekly mock tests unlock 7 days after signup/i)
        .first()
        .waitFor();
      await page.getByText(/Locked until .*unlocks after 90 days/i).waitFor();

      const lockedAttempt = await api('/api/tests/attempts', {
        method: 'POST',
        token: tokenB,
        body: { examType: 'mpt' },
      });
      assert.equal(lockedAttempt.status, 403);
      assert.equal(lockedAttempt.json?.error?.code, 'EXAM_LOCKED');

      const overrideResponse = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/tests/dev-override') &&
          response.request().method() === 'PUT'
      );
      await page.getByRole('button', { name: 'Unlock All' }).click();
      assert.equal((await overrideResponse).status(), 200);
      await page.getByRole('button', { name: /Start 200-MCQ MPT/i }).waitFor();
      const overviewUnlocked = await api('/api/tests/overview', { token: tokenB });
      assert.equal(overviewUnlocked.json.eligibility.devOverride, 'force-unlocked');
      assert.equal(overviewUnlocked.json.eligibility.mockTestUnlocked, true);
      assert.equal(overviewUnlocked.json.eligibility.grandTestUnlocked, true);

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      await page.getByRole('button', { name: /Start 200-MCQ MPT/i }).waitFor();

      const shortageResponse = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/tests/attempts') &&
          response.request().method() === 'POST'
      );
      await page.getByRole('button', { name: /Start 200-MCQ MPT/i }).click();
      const shortage = await shortageResponse;
      assert.equal(shortage.status(), 409);
      const shortageBody = await shortage.json();
      assert.equal(shortageBody?.error?.code, 'INSUFFICIENT_APPROVED_QUESTIONS');
      assert.ok(shortageBody?.error?.message.includes('never repeated'));
      assert.equal(shortageBody?.error?.details?.shortages.length, 5);
      const gaShortage = shortageBody.error.details.shortages.find(
        (item) => item.sectionId === 'general-abilities'
      );
      assert.deepEqual(gaShortage, {
        sectionId: 'general-abilities',
        sectionName: 'General Abilities',
        required: 60,
        available: 0,
      });

      await page.getByText('Could not start MPT', { exact: true }).waitFor();
      await page.getByText('Approved Questions Needed').waitFor();
      await page.getByText(/Questions are never repeated to fill a paper/i).first().waitFor();
      const shortageText = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
      assert(
        shortageText.includes('General Abilities: 0 approved available, 60 required.'),
        'Clear per-section shortage detail missing'
      );

      await page.getByRole('button', { name: 'Back to Tests' }).click();
      await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      const autoResponse = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/tests/dev-override') &&
          response.request().method() === 'PUT'
      );
      await page.getByRole('button', { name: /Auto \(Day 0\)/ }).click();
      assert.equal((await autoResponse).status(), 200);
      await page
        .getByText(/weekly mock tests unlock 7 days after signup/i)
        .first()
        .waitFor();
      const overviewAuto = await api('/api/tests/overview', { token: tokenB });
      assert.equal(overviewAuto.json.eligibility.devOverride, 'auto');
      assert.equal(overviewAuto.json.eligibility.mockTestUnlocked, false);
    });

    const seeded = runPythonStep(
      pyEnv,
      ['-m', 'scripts.e2e_test_db', 'seed-tests'],
      'seed approved test MCQs'
    );
    assert.equal(seeded.database, E2E_DB);
    assert.equal(seeded.inserted, 360);
    console.log('Approved test MCQs seeded: 360 across 12 subjects.');

    await runTest('MPT is server-built, autosaved, resumable and scored on submit', async () => {
      const { page } = await openContext('studentA');
      await login(page, users.studentA);
      await page.goto(`${baseUrl}tests`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      const tokenA = await getToken(page);

      const overrideResponse = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/tests/dev-override') &&
          response.request().method() === 'PUT'
      );
      await page.getByRole('button', { name: 'Unlock All' }).click();
      assert.equal((await overrideResponse).status(), 200);
      await page.getByRole('button', { name: /Start 200-MCQ MPT/i }).waitFor();

      const overview = await api('/api/tests/overview', { token: tokenA });
      assert.equal(overview.status, 200);
      assert.equal(overview.json.config.mpt.passMark, 66);
      assert.equal(overview.json.config.mpt.negativeMarking, 0);
      assert.equal(overview.json.config.grand.totalQuestions, 100);
      assert.equal(overview.json.config.grand.passMark, 40);
      assert.equal(overview.json.eligibility.devOverride, 'force-unlocked');

      const startResponsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/tests/attempts') &&
          response.request().method() === 'POST'
      );
      await page.getByRole('button', { name: /Start 200-MCQ MPT/i }).click();
      const startResponse = await startResponsePromise;
      assert.equal(startResponse.status(), 200);
      const startPayload = await startResponse.json();
      assert.equal(startPayload.resumed, false);
      const attempt = startPayload.attempt;
      assert.equal(attempt.status, 'in_progress');
      assert.equal(attempt.examType, 'mpt');
      assert.equal(attempt.questions.length, 200);
      assert.equal(attempt.rules.passMark, 66);
      assert.equal(attempt.rules.negativeMarking, 0);
      assert.equal(attempt.rules.totalQuestions, 200);
      assert.equal(attempt.rules.durationMinutes, 200);
      assert.equal(
        Date.parse(attempt.expiresAt) - Date.parse(attempt.startedAt),
        200 * 60 * 1000
      );
      assertNoAnswerLeak(startPayload, 'MPT start response');
      const sectionCounts = {};
      for (const question of attempt.questions) {
        sectionCounts[question.sectionId] = (sectionCounts[question.sectionId] || 0) + 1;
      }
      assert.deepEqual(sectionCounts, {
        'general-abilities': 60,
        english: 50,
        'general-knowledge': 50,
        'islamic-studies': 20,
        urdu: 20,
      });
      assert.equal(new Set(attempt.questions.map((q) => q.prompt)).size, 200);
      assert.equal(new Set(attempt.questions.map((q) => q.id)).size, 200);

      await page.getByText('Question 1 of 200').waitFor();
      const timerText = await page.locator('[class*="timerPill"]').textContent();
      const initialTimer = timerToSeconds(timerText);
      assert(initialTimer > 0 && initialTimer <= 200 * 60, `Unexpected timer: ${timerText}`);

      const radios = page
        .getByRole('radiogroup', { name: 'Answer choices' })
        .getByRole('radio');
      await radios.nth(0).click();
      await page.getByRole('button', { name: 'Flag', exact: true }).click();
      await page.getByRole('button', { name: 'Flagged', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await page.getByText('Question 2 of 200').waitFor();
      await radios.nth(1).click();

      await waitForCondition(
        async () => {
          const saved = await api(`/api/tests/attempts/${encodeURIComponent(attempt.id)}`, {
            token: tokenA,
          });
          if (saved.status !== 200) return false;
          const active = saved.json?.attempt || {};
          return (
            Object.keys(active.answers || {}).length === 2 &&
            active.currentIndex === 1 &&
            Array.isArray(active.flaggedIds) &&
            active.flaggedIds.includes(attempt.questions[0].id)
          );
        },
        { label: 'server-side autosave' }
      );
      const savedAttempt = await api(`/api/tests/attempts/${encodeURIComponent(attempt.id)}`, {
        token: tokenA,
      });
      assertNoAnswerLeak(savedAttempt.json, 'autosaved attempt');
      assert.deepEqual(savedAttempt.json.attempt.answers, {
        [attempt.questions[0].id]: 0,
        [attempt.questions[1].id]: 1,
      });
      assert.deepEqual(savedAttempt.json.attempt.flaggedIds, [attempt.questions[0].id]);
      assert.equal(savedAttempt.json.attempt.currentIndex, 1);
      await page.getByText(/Saved .*\(server\)/).waitFor();

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      await page.getByRole('button', { name: /Resume MPT \(2 answered\)/ }).waitFor();

      const resumeResponsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/tests/attempts') &&
          response.request().method() === 'POST'
      );
      await page.getByRole('button', { name: /Resume MPT \(2 answered\)/ }).click();
      const resumeResponse = await resumeResponsePromise;
      assert.equal(resumeResponse.status(), 200);
      const resumePayload = await resumeResponse.json();
      assert.equal(resumePayload.resumed, true);
      assert.equal(resumePayload.attempt.id, attempt.id);
      assert.equal(resumePayload.attempt.currentIndex, 1);
      assert.equal(Object.keys(resumePayload.attempt.answers).length, 2);
      assert.deepEqual(resumePayload.attempt.flaggedIds, [attempt.questions[0].id]);
      assertNoAnswerLeak(resumePayload, 'resumed attempt');

      await page.getByText('Resumed', { exact: true }).waitFor();
      await page.getByText('Question 2 of 200').waitFor();
      assert.equal(await radios.nth(1).getAttribute('aria-checked'), 'true');
      await page.getByRole('button', { name: 'Previous', exact: true }).click();
      await page.getByText('Question 1 of 200').waitFor();
      assert.equal(await radios.nth(0).getAttribute('aria-checked'), 'true');
      await page.getByRole('button', { name: 'Flagged', exact: true }).waitFor();

      const submitResponsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith(`/api/tests/attempts/${attempt.id}/submit`) &&
          response.request().method() === 'POST'
      );
      await page.getByRole('button', { name: /Submit \(2\/200\)/ }).click();
      const submitResponse = await submitResponsePromise;
      assert.equal(submitResponse.status(), 200);
      const submitPayload = await submitResponse.json();
      assertNoAnswerLeak(submitPayload, 'submit response');
      const submitted = submitPayload.attempt;
      assert.equal(submitted.id, attempt.id);
      assert.equal(submitted.status, 'submitted');
      assert.equal(submitted.autoSubmitted, false);
      assert.equal(submitted.totalQuestions, 200);
      assert.equal('questions' in submitted, false);
      const result = submitted.result;
      assert.equal(result.totalAttempted, 2);
      assert.equal(result.totalCorrect, 1);
      assert.equal(result.totalWrong, 1);
      assert.equal(result.totalScore, 1);
      assert.equal(result.totalPossible, 200);
      assert.equal(result.passMark, 66);
      assert.equal(result.passed, false);
      assert.equal(result.sections.length, 5);
      assert.equal(result.weakAreas.length, 5);
      const ga = result.sections.find((section) => section.id === 'general-abilities');
      assert.deepEqual(
        {
          attempted: ga.attempted,
          correct: ga.correct,
          wrong: ga.wrong,
          score: ga.score,
          percent: ga.percent,
          total: ga.total,
        },
        { attempted: 2, correct: 1, wrong: 1, score: 1, percent: 2, total: 60 }
      );

      await page.getByRole('heading', { name: /Score: 1 \/ 200/ }).waitFor();
      await page.getByText(/Pass mark: 66/).waitFor();
      await page.getByRole('heading', { name: /Weak Areas \(5\)/ }).waitFor();

      const history = await api('/api/tests/history', { token: tokenA });
      assert.equal(history.status, 200);
      assert.equal(history.json.attempts.length, 1);
      assert.equal(history.json.attempts[0].id, attempt.id);
      assert.equal('questions' in history.json.attempts[0], false);
      assertNoAnswerLeak(history, 'history response');

      const submittedGet = await api(`/api/tests/attempts/${encodeURIComponent(attempt.id)}`, {
        token: tokenA,
      });
      assert.equal(submittedGet.status, 200);
      assert.equal(submittedGet.json.attempt.status, 'submitted');
      assert.equal('questions' in submittedGet.json.attempt, false);
      assertNoAnswerLeak(submittedGet.json, 'submitted attempt get');

      const duplicateSubmit = await api(
        `/api/tests/attempts/${encodeURIComponent(attempt.id)}/submit`,
        { method: 'POST', token: tokenA }
      );
      assert.equal(duplicateSubmit.status, 200);
      assert.equal(duplicateSubmit.json.attempt.result.totalScore, 1);

      const { page: pageB } = await openContext('studentB-isolation');
      await login(pageB, users.studentB);
      const tokenB = await getToken(pageB);
      const crossAttempt = await api(
        `/api/tests/attempts/${encodeURIComponent(attempt.id)}`,
        { token: tokenB }
      );
      assert.equal(crossAttempt.status, 404);
      assert.equal(crossAttempt.json?.error?.code, 'ATTEMPT_NOT_FOUND');
      const historyB = await api('/api/tests/history', { token: tokenB });
      assert.equal(historyB.status, 200);
      assert.deepEqual(historyB.json.attempts, []);

      await page.getByRole('button', { name: 'Back to Tests' }).click();
      await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      await waitForCondition(
        async () => {
          const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
          return (
            text.includes('Score: 1 / 200') &&
            text.includes(
              'Weak areas: General Abilities, English, General Knowledge, Islamic Studies, Urdu'
            )
          );
        },
        { label: 'MPT history and weak areas on tests page' }
      );
      runState.mptAttemptId = attempt.id;
    });

    await runTest('server createdAt unlock rules and Grand Test with weak weighting', async () => {
      runPythonStep(
        pyEnv,
        [
          '-m',
          'scripts.e2e_test_db',
          'set-created-at',
          '--email',
          'student.a@e2e.css-rehbar.test',
          '--days-ago',
          '10',
        ],
        'shift studentA createdAt to 10 days ago'
      );

      const { page } = await openContext('studentA');
      await login(page, users.studentA);
      await page.goto(`${baseUrl}tests`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      const tokenA = await getToken(page);

      const autoResponse = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/tests/dev-override') &&
          response.request().method() === 'PUT'
      );
      await page.getByRole('button', { name: /Auto \(Day 10\)/ }).click();
      assert.equal((await autoResponse).status(), 200);
      await page.getByText(/weekly cooldown active/i).waitFor();

      const cooldownOverview = await api('/api/tests/overview', { token: tokenA });
      assert.equal(cooldownOverview.status, 200);
      assert(cooldownOverview.json.eligibility.daysSinceJoined >= 10);
      assert.equal(cooldownOverview.json.eligibility.mockTestUnlocked, false);
      assert.equal(cooldownOverview.json.eligibility.mockLockReason, 'cooldown');
      assert(cooldownOverview.json.eligibility.mockDaysRemaining > 0);
      assert(cooldownOverview.json.eligibility.mockDaysRemaining <= 7);
      assert.equal(cooldownOverview.json.eligibility.grandTestUnlocked, false);
      assert.equal(cooldownOverview.json.eligibility.grandLockReason, 'signup');
      assert.equal(cooldownOverview.json.weakAreas.sectionIds.length, 5);
      assert(
        cooldownOverview.json.weakAreas.effectiveWeakSubjectIds.includes(
          'general-science-ability'
        )
      );
      assert.equal(cooldownOverview.json.eligibility.devOverride, 'auto');
      await page.getByText(/Locked until .*unlocks after 90 days/i).waitFor();

      runPythonStep(
        pyEnv,
        [
          '-m',
          'scripts.e2e_test_db',
          'set-created-at',
          '--email',
          'student.a@e2e.css-rehbar.test',
          '--days-ago',
          '95',
        ],
        'shift studentA createdAt to 95 days ago'
      );
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      await page.getByRole('button', { name: 'Start Grand Test' }).waitFor();

      const grandOverview = await api('/api/tests/overview', { token: tokenA });
      assert(grandOverview.json.eligibility.daysSinceJoined >= 95);
      assert.equal(grandOverview.json.eligibility.mockTestUnlocked, false);
      assert.equal(grandOverview.json.eligibility.mockLockReason, 'cooldown');
      assert.equal(grandOverview.json.eligibility.grandTestUnlocked, true);
      assert.equal(grandOverview.json.eligibility.grandLockReason, null);
      assert.equal(grandOverview.json.grandSelection.valid, true);
      assert.equal(grandOverview.json.grandSelection.marks, 600);
      const effectiveWeakIds = grandOverview.json.weakAreas.effectiveWeakSubjectIds;

      const grandStartPromise = page.waitForResponse(
        (response) =>
          response.url().endsWith('/api/tests/attempts') &&
          response.request().method() === 'POST'
      );
      await page.getByRole('button', { name: 'Start Grand Test' }).click();
      const grandStart = await grandStartPromise;
      assert.equal(grandStart.status(), 200);
      const grandPayload = await grandStart.json();
      assertNoAnswerLeak(grandPayload, 'Grand Test start response');
      const grandAttempt = grandPayload.attempt;
      assert.equal(grandAttempt.examType, 'grand');
      assert.equal(grandAttempt.status, 'in_progress');
      assert.equal(grandAttempt.questions.length, 100);
      assert.equal(grandAttempt.rules.totalQuestions, 100);
      assert.equal(grandAttempt.rules.passMark, 40);
      assert.equal(grandAttempt.rules.negativeMarking, 0);
      assert.equal(
        Date.parse(grandAttempt.expiresAt) - Date.parse(grandAttempt.startedAt),
        180 * 60 * 1000
      );
      assert.equal(new Set(grandAttempt.questions.map((q) => q.prompt)).size, 100);
      assert.equal(grandAttempt.rules.sections.length, 11);
      assert.equal(
        grandAttempt.rules.sections.reduce((sum, section) => sum + section.count, 0),
        100
      );
      const compulsorySections = grandAttempt.rules.sections.filter(
        (section) => section.kind === 'compulsory'
      );
      const optionalSections = grandAttempt.rules.sections.filter(
        (section) => section.kind === 'optional'
      );
      assert.equal(compulsorySections.length, 6);
      assert.equal(optionalSections.length, 5);
      assert.deepEqual(
        optionalSections.map((section) => section.id).sort(),
        [...VALID_OPTIONAL_IDS].sort()
      );
      const weakGrandSections = grandAttempt.rules.sections.filter((section) =>
        effectiveWeakIds.includes(section.id)
      );
      const normalGrandSections = grandAttempt.rules.sections.filter(
        (section) => !effectiveWeakIds.includes(section.id)
      );
      assert(weakGrandSections.length >= 1, 'Expected weak subject weighting');
      assert(normalGrandSections.length >= 1, 'Expected normal subjects too');
      const minWeakCount = Math.min(...weakGrandSections.map((section) => section.count));
      const maxNormalCount = Math.max(...normalGrandSections.map((section) => section.count));
      assert(
        minWeakCount > maxNormalCount,
        `Weak subjects should receive more questions: weak=${minWeakCount}, normal=${maxNormalCount}`
      );

      await page.getByText('Question 1 of 100').waitFor();
      const grandRadios = page
        .getByRole('radiogroup', { name: 'Answer choices' })
        .getByRole('radio');
      await grandRadios.nth(0).click();
      await page.getByRole('button', { name: /Submit \(1\/100\)/ }).waitFor();
      const grandSubmitPromise = page.waitForResponse(
        (response) =>
          response.url().endsWith(`/api/tests/attempts/${grandAttempt.id}/submit`) &&
          response.request().method() === 'POST'
      );
      await page.getByRole('button', { name: /Submit \(1\/100\)/ }).click();
      const grandSubmit = await grandSubmitPromise;
      assert.equal(grandSubmit.status(), 200);
      const grandSubmitPayload = await grandSubmit.json();
      assertNoAnswerLeak(grandSubmitPayload, 'Grand Test submit response');
      const grandResult = grandSubmitPayload.attempt.result;
      assert.equal(grandResult.totalAttempted, 1);
      assert.equal(grandResult.totalCorrect, 1);
      assert.equal(grandResult.totalScore, 1);
      assert.equal(grandResult.totalPossible, 100);
      assert.equal(grandResult.passMark, 40);
      assert.equal(grandResult.sections.length, 11);
      assert(grandResult.weakAreas.length >= 1);
      await page.getByRole('heading', { name: /Score: 1 \/ 100/ }).waitFor();
      await page.getByText(/Pass mark: 40/).waitFor();

      const history = await api('/api/tests/history', { token: tokenA });
      assert.equal(history.status, 200);
      assert.equal(history.json.attempts.length, 2);
      assert(history.json.attempts.some((item) => item.examType === 'mpt'));
      assert(history.json.attempts.some((item) => item.examType === 'grand'));
      assertNoAnswerLeak(history, 'history after Grand Test');

      await page.getByRole('button', { name: 'Back to Tests' }).click();
      await page.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      await waitForCondition(
        async () => {
          const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
          return text.includes('Score: 1 / 200') && text.includes('Score: 1 / 100');
        },
        { label: 'MPT and Grand Test history on tests page' }
      );

      runPythonStep(
        pyEnv,
        [
          '-m',
          'scripts.e2e_test_db',
          'set-created-at',
          '--email',
          'student.b@e2e.css-rehbar.test',
          '--days-ago',
          '8',
        ],
        'shift studentB createdAt to 8 days ago'
      );
      const { page: pageB } = await openContext('studentB-day8');
      await login(pageB, users.studentB);
      await pageB.goto(`${baseUrl}tests`, { waitUntil: 'domcontentloaded' });
      await pageB.getByRole('heading', { name: /Mock Tests, MPT & Grand Test/i }).waitFor();
      await pageB.getByRole('button', { name: /Start 200-MCQ MPT/i }).waitFor();
      const tokenB = await getToken(pageB);
      const overviewB = await api('/api/tests/overview', { token: tokenB });
      assert(overviewB.json.eligibility.daysSinceJoined >= 8);
      assert.equal(overviewB.json.eligibility.mockTestUnlocked, true);
      assert.equal(overviewB.json.eligibility.mockLockReason, null);
      assert.equal(overviewB.json.eligibility.grandTestUnlocked, false);
      assert.equal(overviewB.json.eligibility.grandLockReason, 'signup');
      assert(overviewB.json.eligibility.grandDaysRemaining > 0);
      const historyB = await api('/api/tests/history', { token: tokenB });
      assert.deepEqual(historyB.json.attempts, []);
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
