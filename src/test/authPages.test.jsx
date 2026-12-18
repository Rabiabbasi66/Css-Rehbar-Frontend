import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';

const mocks = vi.hoisted(() => {
  const state = { user: null, error: null };
  return {
    state,
    loginWithEmail: vi.fn(),
    registerWithEmail: vi.fn(),
    signInWithGoogle: vi.fn(),
    requestPasswordReset: vi.fn(),
    resendVerificationEmail: vi.fn(),
    refreshEmailVerification: vi.fn(),
    logoutSession: vi.fn(),
    updateProfileSettings: vi.fn(),
    deleteAccountRequest: vi.fn(),
  };
});

vi.mock('../services/authService', () => ({
  ROLES: { STUDENT: 'student', ADMIN: 'admin' },
  getCurrentSessionUser: () => mocks.state.user,
  subscribeToAuthState: (onChange) => {
    onChange(mocks.state);
    return () => {};
  },
  loginWithEmail: mocks.loginWithEmail,
  registerWithEmail: mocks.registerWithEmail,
  signInWithGoogle: mocks.signInWithGoogle,
  requestPasswordReset: mocks.requestPasswordReset,
  resendVerificationEmail: mocks.resendVerificationEmail,
  refreshEmailVerification: mocks.refreshEmailVerification,
  logoutSession: mocks.logoutSession,
  updateProfileSettings: mocks.updateProfileSettings,
  deleteAccountRequest: mocks.deleteAccountRequest,
}));

const student = {
  uid: 'student-1',
  name: 'Ayesha Khan',
  email: 'ayesha@example.com',
  role: 'student',
  emailVerified: true,
  createdAt: '2026-12-01T00:00:00Z',
  settings: {},
};

function seedUser(user) {
  mocks.state.user = user;
  mocks.state.error = null;
}

function renderAt(path) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

function signInProfile(profile) {
  mocks.state.user = profile;
  mocks.state.error = null;
  return profile;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.state.user = null;
  mocks.state.error = null;
  mocks.loginWithEmail.mockImplementation(async ({ email }) =>
    signInProfile({ ...student, email })
  );
  mocks.signInWithGoogle.mockImplementation(async () =>
    signInProfile({ ...student, email: 'google@example.com' })
  );
  mocks.logoutSession.mockResolvedValue({ signedOut: true });
});

describe('login page', () => {
  it('submits email/password to the real auth service and opens the profile', async () => {
    renderAt('/login');
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'ayesha@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: /candidate profile/i })).toBeTruthy();
    expect(mocks.loginWithEmail).toHaveBeenCalledWith({
      email: 'ayesha@example.com',
      password: 'password123',
    });
  });

  it('shows a clear error when login fails', async () => {
    mocks.loginWithEmail.mockRejectedValueOnce(new Error('Incorrect email or password.'));
    renderAt('/login');
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'ayesha@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'wrongpass1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Incorrect email or password.'
    );
    expect(window.location.pathname).toBe('/login');
  });

  it('supports Google sign-in from the login page', async () => {
    renderAt('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Log in with Google' }));

    expect(await screen.findByRole('heading', { name: /candidate profile/i })).toBeTruthy();
    expect(mocks.signInWithGoogle).toHaveBeenCalledTimes(1);
  });
});

describe('register and verification pages', () => {
  it('registers a new student and sends them to verify their email', async () => {
    mocks.registerWithEmail.mockResolvedValueOnce({
      profile: signInProfile({ ...student, emailVerified: false }),
      verificationEmailSent: false,
    });
    renderAt('/register');
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Ayesha Khan' } });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'ayesha@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      await screen.findByRole('heading', { name: /verify your email address/i })
    ).toBeTruthy();
    expect(window.location.pathname).toBe('/verify-email');
    expect(mocks.registerWithEmail).toHaveBeenCalledWith({
      name: 'Ayesha Khan',
      email: 'ayesha@example.com',
      password: 'password123',
    });
    expect(screen.getByText(/verification email could not be sent/i)).toBeTruthy();
  });

  it('checks verification, keeps the user on the page until verified, then opens profile', async () => {
    seedUser({ ...student, emailVerified: false });
    mocks.refreshEmailVerification
      .mockResolvedValueOnce({ ...student, emailVerified: false })
      .mockResolvedValueOnce({ ...student, emailVerified: true });

    renderAt('/verify-email');
    fireEvent.click(screen.getByRole('button', { name: /i've verified my email/i }));
    expect(
      await screen.findByText(/your email is not verified yet/i)
    ).toBeTruthy();
    expect(window.location.pathname).toBe('/verify-email');

    fireEvent.click(screen.getByRole('button', { name: /i've verified my email/i }));
    expect(
      await screen.findByRole('heading', { name: /candidate profile/i })
    ).toBeTruthy();
    expect(window.location.pathname).toBe('/profile');
  });

  it('resends the verification email with clear feedback', async () => {
    seedUser({ ...student, emailVerified: false });
    mocks.resendVerificationEmail.mockResolvedValueOnce({
      sent: true,
      email: 'ayesha@example.com',
    });
    renderAt('/verify-email');
    fireEvent.click(screen.getByRole('button', { name: /resend verification email/i }));

    expect(
      await screen.findByText(/verification email re-sent to ayesha@example.com/i)
    ).toBeTruthy();
  });

  it('requests a password reset without revealing whether the account exists', async () => {
    mocks.requestPasswordReset.mockResolvedValueOnce({
      sent: true,
      email: 'ayesha@example.com',
    });
    renderAt('/forgot-password');
    fireEvent.change(screen.getByLabelText('Registered email'), {
      target: { value: 'ayesha@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

    expect(await screen.findByText(/if an account exists for/i)).toBeTruthy();
    expect(mocks.requestPasswordReset).toHaveBeenCalledWith({ email: 'ayesha@example.com' });
  });
});

describe('profile settings and account deletion', () => {
  it('saves study settings to the server and shows the returned values', async () => {
    seedUser(student);
    const updated = {
      ...student,
      settings: { attemptYear: '2028', dailyHours: '6' },
    };
    mocks.updateProfileSettings.mockResolvedValueOnce(updated);
    renderAt('/profile');

    fireEvent.change(screen.getByLabelText('Target CSS Attempt Year'), {
      target: { value: '2028' },
    });
    fireEvent.change(screen.getByLabelText('Daily Study Target (Hours)'), {
      target: { value: '6' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save settings/i }));

    expect(await screen.findByText(/settings saved to your profile/i)).toBeTruthy();
    expect(mocks.updateProfileSettings).toHaveBeenCalledWith({
      attemptYear: '2028',
      dailyHours: '6',
    });
  });

  it('shows the backend error when saving settings fails', async () => {
    seedUser(student);
    mocks.updateProfileSettings.mockRejectedValueOnce(
      new Error('The database is temporarily unavailable. Please try again.')
    );
    renderAt('/profile');
    fireEvent.click(screen.getByRole('button', { name: /save settings/i }));

    expect(
      await screen.findByText(/the database is temporarily unavailable/i)
    ).toBeTruthy();
  });

  it('keeps the user signed in after a partial deletion failure and finishes on retry', async () => {
    seedUser(student);
    const partial = new Error(
      'Your saved data was removed, but your sign-in account could not be deleted. Please retry to finish deleting your account.'
    );
    partial.details = {
      retryable: true,
      steps: { mongodb: 'deleted', firebase: 'failed' },
    };
    mocks.deleteAccountRequest
      .mockRejectedValueOnce(partial)
      .mockResolvedValueOnce({ deleted: true });

    renderAt('/profile');
    fireEvent.click(screen.getByRole('button', { name: /delete account/i }));
    fireEvent.change(screen.getByLabelText(/type delete to confirm/i), {
      target: { value: 'DELETE' },
    });
    fireEvent.click(screen.getByRole('button', { name: /confirm delete account/i }));

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /sign-in account could not be deleted/i
    );
    expect(window.location.pathname).toBe('/profile');
    const retry = screen.getByRole('button', { name: /retry delete account/i });
    fireEvent.click(retry);

    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(mocks.deleteAccountRequest).toHaveBeenCalledTimes(2);
  });
});
