import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../App';

const authMock = vi.hoisted(() => ({
  state: { user: null, error: null },
  listeners: [],
}));

vi.mock('../services/authService', () => ({
  ROLES: { STUDENT: 'student', ADMIN: 'admin' },
  getCurrentSessionUser: () => authMock.state.user,
  subscribeToAuthState: (onChange) => {
    authMock.listeners.push(onChange);
    onChange(authMock.state);
    return () => {
      authMock.listeners = authMock.listeners.filter((listener) => listener !== onChange);
    };
  },
  loginWithEmail: vi.fn(async () => authMock.state.user),
  registerWithEmail: vi.fn(async () => ({
    profile: authMock.state.user,
    verificationEmailSent: true,
  })),
  signInWithGoogle: vi.fn(async () => authMock.state.user),
  requestPasswordReset: vi.fn(async ({ email }) => ({ sent: true, email })),
  resendVerificationEmail: vi.fn(async () => ({
    sent: true,
    email: authMock.state.user?.email,
  })),
  refreshEmailVerification: vi.fn(async () => authMock.state.user),
  logoutSession: vi.fn(async () => ({ signedOut: true })),
  updateProfileSettings: vi.fn(async () => authMock.state.user),
  deleteAccountRequest: vi.fn(async () => ({ deleted: true })),
  getAuthToken: vi.fn(async () => 'test-token'),
}));

const studentUser = {
  uid: 'test-student',
  name: 'Test Student',
  email: 'student@example.com',
  role: 'student',
  emailVerified: true,
  createdAt: new Date().toISOString(),
  settings: {},
};

const adminUser = {
  uid: 'test-admin',
  name: 'Test Admin',
  email: 'admin@example.com',
  role: 'admin',
  emailVerified: true,
  createdAt: new Date().toISOString(),
  settings: {},
};

function seedUser(user) {
  authMock.state = { user, error: null };
}

function renderAt(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

beforeEach(() => {
  authMock.state = { user: null, error: null };
  authMock.listeners = [];
  const nowIso = new Date().toISOString();
  const overview = {
    serverTime: nowIso,
    config: {
      mpt: {
        id: 'mpt-200',
        examType: 'mpt',
        title: 'CSS MPT Full-Length Simulator',
        totalQuestions: 200,
        durationMinutes: 200,
        totalMarks: 200,
        passMark: 66,
        marksPerCorrect: 1,
        negativeMarking: 0,
        weakAreaThresholdPercent: 45,
        sections: [
          { id: 'general-abilities', name: 'General Abilities', count: 60 },
          { id: 'english', name: 'English', count: 50 },
          { id: 'general-knowledge', name: 'General Knowledge', count: 50 },
          { id: 'islamic-studies', name: 'Islamic Studies', count: 20 },
          { id: 'urdu', name: 'Urdu', count: 20 },
        ],
      },
      grand: {
        id: 'grand-test',
        examType: 'grand',
        title: 'CSS Grand Test — Compulsory & Optional',
        unlockAfterDays: 90,
        totalQuestions: 100,
        durationMinutes: 180,
        totalMarks: 100,
        passMark: 40,
        marksPerCorrect: 1,
        negativeMarking: 0,
        weakAreaThresholdPercent: 45,
        weakSubjectWeight: 2,
        normalSubjectWeight: 1,
      },
    },
    unlock: { mockTestUnlockDays: 7, mockTestIntervalDays: 7, grandTestUnlockDays: 90 },
    eligibility: {
      daysSinceJoined: 10,
      mockTestUnlocked: true,
      grandTestUnlocked: false,
      mockLockReason: null,
      grandLockReason: 'signup',
      mockDaysRemaining: 0,
      grandDaysRemaining: 80,
      nextMockUnlockDate: null,
      mockCooldownUntil: null,
      grandTestUnlockDate: nowIso,
      devOverrideEnabled: false,
      devOverride: 'auto',
    },
    activeAttempts: { mpt: null, grand: null },
    weakAreas: { sectionIds: [], subjectIds: [], effectiveWeakSubjectIds: [] },
    grandSelection: { selectedOptionalIds: [], valid: false, marks: 0, errors: [] },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const target = String(url);
      if (target.endsWith('/api/admin/content')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          text: async () => JSON.stringify({ pdfs: [], mcqs: [] }),
          json: async () => ({ pdfs: [], mcqs: [] }),
        };
      }
      if (target.endsWith('/api/tests/overview')) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify(overview),
          json: async () => overview,
        };
      }
      if (target.endsWith('/api/tests/history')) {
        const history = { attempts: [] };
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify(history),
          json: async () => history,
        };
      }
      throw new Error(`Unexpected fetch: ${url}`);
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('protected routes (unauthenticated)', () => {
  it('redirects /tests to the login page', async () => {
    renderAt('/tests');
    expect(
      await screen.findByRole('heading', { name: /log in to css rehbar/i })
    ).toBeTruthy();
    expect(window.location.pathname).toBe('/login');
  });

  it('redirects /ask-ai (Ask AI & writing practice) to the login page', async () => {
    renderAt('/ask-ai');
    expect(
      await screen.findByRole('heading', { name: /log in to css rehbar/i })
    ).toBeTruthy();
    expect(window.location.pathname).toBe('/login');
  });

  it('redirects /profile to the login page', async () => {
    renderAt('/profile');
    expect(
      await screen.findByRole('heading', { name: /log in to css rehbar/i })
    ).toBeTruthy();
  });

  it('redirects /prepare to the login page', async () => {
    renderAt('/prepare');
    expect(
      await screen.findByRole('heading', { name: /log in to css rehbar/i })
    ).toBeTruthy();
    expect(window.location.pathname).toBe('/login');
  });

  it('shows a clear session error with retry when the backend cannot be reached', async () => {
    authMock.state = {
      user: null,
      error: new Error('Could not reach the server. Check your internet connection.'),
    };
    renderAt('/profile');
    expect(await screen.findByText(/could not load your session/i)).toBeTruthy();
    expect(screen.getByText(/could not reach the server/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /try again/i })).toBeTruthy();
  });
});

describe('protected routes (signed in)', () => {
  it('lets a verified student open /tests', async () => {
    seedUser(studentUser);
    renderAt('/tests');
    expect(
      await screen.findByRole('heading', { name: /mock tests, mpt & grand test/i })
    ).toBeTruthy();
  });

  it('lets a verified student open /ask-ai', async () => {
    seedUser(studentUser);
    renderAt('/ask-ai');
    expect(
      await screen.findByRole('heading', { name: /ask ai & writing practice/i })
    ).toBeTruthy();
  });

  it('blocks a student from /admin', async () => {
    seedUser(studentUser);
    renderAt('/admin');
    expect(await screen.findByRole('heading', { name: /access restricted/i })).toBeTruthy();
  });

  it('sends an unverified student from /profile to email verification', async () => {
    seedUser({ ...studentUser, emailVerified: false });
    renderAt('/profile');
    expect(
      await screen.findByRole('heading', { name: /verify your email address/i })
    ).toBeTruthy();
    expect(window.location.pathname).toBe('/verify-email');
  });

  it('sends an unverified student from /tests and /ask-ai to email verification', async () => {
    seedUser({ ...studentUser, emailVerified: false });
    const testsView = renderAt('/tests');
    expect(
      await screen.findByRole('heading', { name: /verify your email address/i })
    ).toBeTruthy();
    expect(window.location.pathname).toBe('/verify-email');
    testsView.unmount();

    seedUser({ ...studentUser, emailVerified: false });
    const prepareView = renderAt('/prepare');
    expect(
      await screen.findByRole('heading', { name: /verify your email address/i })
    ).toBeTruthy();
    expect(window.location.pathname).toBe('/verify-email');
    prepareView.unmount();

    seedUser({ ...studentUser, emailVerified: false });
    renderAt('/ask-ai');
    expect(
      await screen.findByRole('heading', { name: /verify your email address/i })
    ).toBeTruthy();
    expect(window.location.pathname).toBe('/verify-email');
  });

  it('lets the admin role open /admin', async () => {
    seedUser(adminUser);
    renderAt('/admin');
    expect(
      await screen.findByRole(
        'heading',
        { name: /admin content console/i },
        { timeout: 4000 }
      )
    ).toBeTruthy();
  });
});
