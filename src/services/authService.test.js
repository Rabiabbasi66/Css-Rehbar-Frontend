import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '../config/storageKeys';
import { ApiError } from './apiClient';

const mocks = vi.hoisted(() => {
  const auth = { currentUser: null };
  const firebase = {
    createUserWithEmailAndPassword: vi.fn(),
    onAuthStateChanged: vi.fn(),
    sendEmailVerification: vi.fn(),
    sendPasswordResetEmail: vi.fn(),
    signInWithEmailAndPassword: vi.fn(),
    signInWithPopup: vi.fn(),
    signOut: vi.fn(),
    updateProfile: vi.fn(),
  };
  return { auth, firebase };
});

vi.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: mocks.firebase.createUserWithEmailAndPassword,
  GoogleAuthProvider: class GoogleAuthProvider {
    constructor() {
      this.setCustomParameters = vi.fn();
    }
  },
  onAuthStateChanged: mocks.firebase.onAuthStateChanged,
  sendEmailVerification: mocks.firebase.sendEmailVerification,
  sendPasswordResetEmail: mocks.firebase.sendPasswordResetEmail,
  signInWithEmailAndPassword: mocks.firebase.signInWithEmailAndPassword,
  signInWithPopup: mocks.firebase.signInWithPopup,
  signOut: mocks.firebase.signOut,
  updateProfile: mocks.firebase.updateProfile,
}));

vi.mock('./firebaseClient', () => ({
  getFirebaseAuth: () => mocks.auth,
}));

import {
  ROLES,
  deleteAccountRequest,
  getAuthToken,
  getCurrentSessionUser,
  loginWithEmail,
  logoutSession,
  refreshEmailVerification,
  registerWithEmail,
  requestPasswordReset,
  resendVerificationEmail,
  signInWithGoogle,
  subscribeToAuthState,
  updateProfileSettings,
} from './authService';

function makeResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === undefined ? '' : JSON.stringify(payload)),
  };
}

function serverProfile(overrides = {}) {
  return {
    uid: 'fb-uid',
    name: 'Ali Raza',
    email: 'ali@example.com',
    role: 'student',
    emailVerified: false,
    createdAt: '2026-12-18T00:00:00Z',
    settings: {},
    ...overrides,
  };
}

function makeFirebaseUser(overrides = {}) {
  return {
    uid: 'fb-uid',
    email: 'ali@example.com',
    emailVerified: false,
    getIdToken: vi.fn(async () => 'id-token-123'),
    reload: vi.fn(async () => {}),
    ...overrides,
  };
}

let fetchMock;

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.auth.currentUser = null;
  mocks.firebase.signOut.mockResolvedValue(undefined);
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('roles and login', () => {
  it('exposes only student and admin roles', () => {
    expect(ROLES).toEqual({ STUDENT: 'student', ADMIN: 'admin' });
  });

  it('logs in with normalized email and loads the server profile', async () => {
    const user = makeFirebaseUser();
    mocks.firebase.signInWithEmailAndPassword.mockResolvedValue({ user });
    const profile = serverProfile({ emailVerified: true });
    fetchMock.mockResolvedValue(makeResponse(200, profile));

    const result = await loginWithEmail({ email: '  Ali@Example.com ', password: 'password123' });

    expect(mocks.firebase.signInWithEmailAndPassword).toHaveBeenCalledWith(
      mocks.auth,
      'ali@example.com',
      'password123'
    );
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8000/api/me',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: 'Bearer id-token-123' }),
      })
    );
    expect(result).toEqual(profile);
    expect(getCurrentSessionUser()).toEqual(profile);
    expect(localStorage.length).toBe(0);
  });

  it('does not grant admin from an email containing "admin"', async () => {
    const user = makeFirebaseUser({ email: 'admin@example.com' });
    mocks.firebase.signInWithEmailAndPassword.mockResolvedValue({ user });
    fetchMock.mockResolvedValue(
      makeResponse(200, serverProfile({ email: 'admin@example.com', role: 'student' }))
    );

    const profile = await loginWithEmail({ email: 'admin@example.com', password: 'password123' });
    expect(profile.role).toBe('student');
  });

  it('passes the personal-mode allowlist error from the backend on login', async () => {
    const before = getCurrentSessionUser();
    const user = makeFirebaseUser({ email: 'stranger@example.com' });
    mocks.firebase.signInWithEmailAndPassword.mockResolvedValue({ user });
    fetchMock.mockResolvedValue(
      makeResponse(403, {
        error: {
          code: 'EMAIL_NOT_ALLOWED',
          message: 'This app is in personal mode. This email is not on the allowed list.',
        },
      })
    );

    await expect(
      loginWithEmail({ email: 'stranger@example.com', password: 'password123' })
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 403,
      code: 'EMAIL_NOT_ALLOWED',
      message: 'This app is in personal mode. This email is not on the allowed list.',
    });
    expect(getCurrentSessionUser()).toBe(before);
  });

  it('requires email and password and maps Firebase errors clearly', async () => {
    await expect(loginWithEmail({ email: '', password: '' })).rejects.toThrow(/required/i);
    expect(mocks.firebase.signInWithEmailAndPassword).not.toHaveBeenCalled();

    mocks.firebase.signInWithEmailAndPassword.mockRejectedValue({
      code: 'auth/invalid-credential',
    });
    await expect(
      loginWithEmail({ email: 'ali@example.com', password: 'wrong-password' })
    ).rejects.toThrow(/incorrect email or password/i);

    mocks.firebase.signInWithEmailAndPassword.mockRejectedValue({
      code: 'auth/too-many-requests',
    });
    await expect(
      loginWithEmail({ email: 'ali@example.com', password: 'password123' })
    ).rejects.toThrow(/too many attempts/i);
  });

  it('logs out through Firebase and clears the in-memory profile', async () => {
    await logoutSession();
    expect(mocks.firebase.signOut).toHaveBeenCalledWith(mocks.auth);
    expect(getCurrentSessionUser()).toBeNull();
  });
});

describe('registration', () => {
  it('creates the Firebase account, sends verification, and uses the student profile from the server', async () => {
    const user = makeFirebaseUser({ email: 'ali@example.com', emailVerified: false });
    const profile = serverProfile();
    mocks.firebase.createUserWithEmailAndPassword.mockResolvedValue({ user });
    mocks.firebase.updateProfile.mockResolvedValue(undefined);
    mocks.firebase.sendEmailVerification.mockResolvedValue(undefined);
    fetchMock.mockResolvedValue(makeResponse(200, profile));

    const result = await registerWithEmail({
      name: '  Ali Raza ',
      email: ' Ali@Example.com ',
      password: 'password123',
      role: 'admin',
    });

    expect(mocks.firebase.createUserWithEmailAndPassword).toHaveBeenCalledWith(
      mocks.auth,
      'ali@example.com',
      'password123'
    );
    expect(mocks.firebase.updateProfile).toHaveBeenCalledWith(user, {
      displayName: 'Ali Raza',
    });
    expect(user.getIdToken).toHaveBeenCalledWith(true);
    expect(mocks.firebase.sendEmailVerification).toHaveBeenCalledWith(user);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8000/api/me',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer id-token-123' }),
      })
    );
    expect(result.profile.role).toBe('student');
    expect(result.profile.emailVerified).toBe(false);
    expect(result.verificationEmailSent).toBe(true);
    expect(getCurrentSessionUser()).toEqual(profile);
    expect(localStorage.length).toBe(0);
  });

  it('rejects invalid registration details before calling Firebase', async () => {
    await expect(
      registerWithEmail({ name: '', email: 'bad', password: 'short' })
    ).rejects.toThrow(/valid name/i);
    expect(mocks.firebase.createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('keeps the new account when the verification email is rate-limited', async () => {
    const user = makeFirebaseUser();
    mocks.firebase.createUserWithEmailAndPassword.mockResolvedValue({ user });
    mocks.firebase.updateProfile.mockResolvedValue(undefined);
    mocks.firebase.sendEmailVerification.mockRejectedValue({ code: 'auth/too-many-requests' });
    fetchMock.mockResolvedValue(makeResponse(200, serverProfile()));

    const result = await registerWithEmail({
      name: 'Ali Raza',
      email: 'ali@example.com',
      password: 'password123',
    });
    expect(result.verificationEmailSent).toBe(false);
    expect(result.profile.role).toBe('student');
  });

  it('maps email-already-in-use to a clear error', async () => {
    mocks.firebase.createUserWithEmailAndPassword.mockRejectedValue({
      code: 'auth/email-already-in-use',
    });
    await expect(
      registerWithEmail({ name: 'Ali', email: 'ali@example.com', password: 'password123' })
    ).rejects.toThrow(/already exists/i);
  });
});

describe('Google sign-in and password reset', () => {
  it('signs in with Google popup and loads the verified server profile', async () => {
    const user = makeFirebaseUser({ email: 'google@example.com', emailVerified: true });
    let capturedProvider;
    mocks.firebase.signInWithPopup.mockImplementation(async (auth, provider) => {
      capturedProvider = provider;
      return { user };
    });
    const profile = serverProfile({
      email: 'google@example.com',
      emailVerified: true,
      role: 'student',
    });
    fetchMock.mockResolvedValue(makeResponse(200, profile));

    const result = await signInWithGoogle();

    expect(mocks.firebase.signInWithPopup).toHaveBeenCalledWith(mocks.auth, capturedProvider);
    expect(capturedProvider.setCustomParameters).toHaveBeenCalledWith({
      prompt: 'select_account',
    });
    expect(result).toEqual(profile);
  });

  it('turns popup cancellation into a friendly message', async () => {
    mocks.firebase.signInWithPopup.mockRejectedValue({ code: 'auth/popup-closed-by-user' });
    await expect(signInWithGoogle()).rejects.toThrow(/cancelled/i);
  });

  it('sends a password reset email without revealing missing accounts', async () => {
    mocks.firebase.sendPasswordResetEmail.mockResolvedValue(undefined);
    const result = await requestPasswordReset({ email: ' Ali@Example.com ' });
    expect(mocks.firebase.sendPasswordResetEmail).toHaveBeenCalledWith(
      mocks.auth,
      'ali@example.com'
    );
    expect(result).toEqual({ sent: true, email: 'ali@example.com' });

    mocks.firebase.sendPasswordResetEmail.mockRejectedValue({ code: 'auth/user-not-found' });
    await expect(requestPasswordReset({ email: 'missing@example.com' })).resolves.toEqual({
      sent: true,
      email: 'missing@example.com',
    });

    mocks.firebase.sendPasswordResetEmail.mockRejectedValue({ code: 'auth/invalid-email' });
    await expect(requestPasswordReset({ email: 'bad-email' })).rejects.toThrow(
      /valid email address/i
    );
  });
});

describe('email verification', () => {
  it('resends the verification email for an unverified signed-in user', async () => {
    mocks.auth.currentUser = makeFirebaseUser({ email: 'ali@example.com' });
    mocks.firebase.sendEmailVerification.mockResolvedValue(undefined);

    const result = await resendVerificationEmail();
    expect(mocks.firebase.sendEmailVerification).toHaveBeenCalledWith(mocks.auth.currentUser);
    expect(result).toEqual({ sent: true, email: 'ali@example.com' });
  });

  it('reports already verified users and requires a signed-in user', async () => {
    await expect(resendVerificationEmail()).rejects.toThrow(/no signed-in user/i);

    mocks.auth.currentUser = makeFirebaseUser({ emailVerified: true });
    fetchMock.mockResolvedValue(
      makeResponse(200, serverProfile({ emailVerified: true }))
    );
    const result = await resendVerificationEmail();
    expect(result).toEqual({ sent: false, alreadyVerified: true, email: 'ali@example.com' });
    expect(mocks.firebase.sendEmailVerification).not.toHaveBeenCalled();
  });

  it('reloads the user, forces a token refresh, and refreshes the backend profile', async () => {
    const user = makeFirebaseUser();
    user.reload.mockImplementation(async () => {
      user.emailVerified = true;
      user.getIdToken.mockResolvedValue('verified-token');
    });
    mocks.auth.currentUser = user;
    const profile = serverProfile({ emailVerified: true });
    fetchMock.mockResolvedValue(makeResponse(200, profile));

    const result = await refreshEmailVerification();

    expect(user.reload).toHaveBeenCalled();
    expect(user.getIdToken).toHaveBeenCalledWith(true);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8000/api/me',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer verified-token' }),
      })
    );
    expect(result.emailVerified).toBe(true);
    expect(getCurrentSessionUser().emailVerified).toBe(true);
  });

  it('keeps the user unverified when Firebase still reports unverified', async () => {
    const user = makeFirebaseUser();
    mocks.auth.currentUser = user;
    fetchMock.mockResolvedValue(makeResponse(200, serverProfile({ emailVerified: false })));

    const result = await refreshEmailVerification();
    expect(result.emailVerified).toBe(false);
  });
});

describe('profile settings', () => {
  it('saves settings through the backend and updates the session profile', async () => {
    const user = makeFirebaseUser();
    mocks.auth.currentUser = user;
    const updated = serverProfile({
      emailVerified: true,
      settings: { attemptYear: '2028', dailyHours: '5' },
    });
    fetchMock.mockResolvedValue(makeResponse(200, updated));

    const result = await updateProfileSettings({ attemptYear: '2028', dailyHours: '5' });

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8000/api/me/settings',
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.objectContaining({ Authorization: 'Bearer id-token-123' }),
        body: JSON.stringify({ attemptYear: '2028', dailyHours: '5' }),
      })
    );
    expect(result.settings).toEqual({ attemptYear: '2028', dailyHours: '5' });
    expect(getCurrentSessionUser()).toEqual(updated);
  });

  it('validates settings locally before sending', async () => {
    mocks.auth.currentUser = makeFirebaseUser();
    await expect(
      updateProfileSettings({ attemptYear: 'abcd', dailyHours: '4' })
    ).rejects.toThrow(/4-digit attempt year/i);
    await expect(
      updateProfileSettings({ attemptYear: '2028', dailyHours: '0' })
    ).rejects.toThrow(/between 1 and 16/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('passes backend error messages through as ApiError', async () => {
    mocks.auth.currentUser = makeFirebaseUser();
    fetchMock.mockResolvedValue(
      makeResponse(403, {
        error: {
          code: 'EMAIL_NOT_VERIFIED',
          message: 'Please verify your email address before using study features.',
        },
      })
    );

    await expect(
      updateProfileSettings({ attemptYear: '2028', dailyHours: '4' })
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 403,
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Please verify your email address before using study features.',
    });
  });
});

describe('getAuthToken', () => {
  it('returns the current Firebase ID token and rejects when signed out', async () => {
    mocks.auth.currentUser = null;
    await expect(getAuthToken()).rejects.toThrow(/log in to continue/i);

    const user = makeFirebaseUser();
    mocks.auth.currentUser = user;
    await expect(getAuthToken()).resolves.toBe('id-token-123');
    expect(user.getIdToken).toHaveBeenCalledWith(false);

    await expect(getAuthToken(true)).resolves.toBe('id-token-123');
    expect(user.getIdToken).toHaveBeenCalledWith(true);
  });
});

describe('account deletion', () => {
  it('deletes through the backend, clears local data, and signs out of Firebase', async () => {
    mocks.auth.currentUser = makeFirebaseUser();
    localStorage.setItem(STORAGE_KEYS.grandAutosave, '{"selectedOptionalIds":[]}');
    localStorage.setItem(STORAGE_KEYS.mptAutosave, '{"answers":{}}');
    fetchMock.mockResolvedValue(makeResponse(200, { deleted: true }));

    const result = await deleteAccountRequest();

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8000/api/me',
      expect.objectContaining({
        method: 'DELETE',
        headers: expect.objectContaining({ Authorization: 'Bearer id-token-123' }),
      })
    );
    expect(result).toEqual({ deleted: true });
    expect(localStorage.getItem(STORAGE_KEYS.grandAutosave)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.mptAutosave)).toBeNull();
    expect(getCurrentSessionUser()).toBeNull();
    expect(mocks.firebase.signOut).toHaveBeenCalledWith(mocks.auth);
  });

  it('keeps the session and local data on partial failure so a retry can finish', async () => {
    mocks.auth.currentUser = makeFirebaseUser();
    localStorage.setItem(STORAGE_KEYS.mptAutosave, '{"answers":{}}');
    fetchMock.mockResolvedValueOnce(
      makeResponse(503, {
        error: {
          code: 'ACCOUNT_DELETION_INCOMPLETE',
          message:
            'Your saved data was removed, but your sign-in account could not be deleted. Please retry to finish deleting your account.',
          details: {
            retryable: true,
            steps: { mongodb: 'deleted', firebase: 'failed' },
          },
        },
      })
    );

    let failure;
    try {
      await deleteAccountRequest();
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(ApiError);
    expect(failure.code).toBe('ACCOUNT_DELETION_INCOMPLETE');
    expect(failure.details).toEqual({
      retryable: true,
      steps: { mongodb: 'deleted', firebase: 'failed' },
    });
    expect(localStorage.getItem(STORAGE_KEYS.mptAutosave)).not.toBeNull();
    expect(mocks.firebase.signOut).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(makeResponse(200, { deleted: true }));
    await expect(deleteAccountRequest()).resolves.toEqual({ deleted: true });
    expect(localStorage.getItem(STORAGE_KEYS.mptAutosave)).toBeNull();
    expect(mocks.firebase.signOut).toHaveBeenCalledWith(mocks.auth);
  });

  it('finishes local cleanup when the Firebase user is already gone', async () => {
    const user = makeFirebaseUser();
    user.getIdToken.mockRejectedValue({ code: 'auth/user-not-found' });
    mocks.auth.currentUser = user;
    localStorage.setItem(STORAGE_KEYS.weakAreas, '{"subjectIds":[]}');

    await expect(deleteAccountRequest()).resolves.toEqual({ deleted: true });
    expect(localStorage.getItem(STORAGE_KEYS.weakAreas)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(getCurrentSessionUser()).toBeNull();
  });
});

describe('auth state subscription', () => {
  it('emits null user when signed out and the backend profile when signed in', async () => {
    let firebaseCallback;
    const unsubscribe = vi.fn();
    mocks.firebase.onAuthStateChanged.mockImplementation((auth, callback) => {
      firebaseCallback = callback;
      return unsubscribe;
    });
    const profile = serverProfile({ emailVerified: true });
    fetchMock.mockResolvedValue(makeResponse(200, profile));
    const onChange = vi.fn();

    const stop = subscribeToAuthState(onChange);

    await firebaseCallback(null);
    expect(onChange).toHaveBeenLastCalledWith({ user: null, error: null });
    expect(getCurrentSessionUser()).toBeNull();

    await firebaseCallback(makeFirebaseUser());
    expect(onChange).toHaveBeenLastCalledWith({ user: profile, error: null });
    expect(getCurrentSessionUser()).toEqual(profile);

    stop();
    expect(unsubscribe).toHaveBeenCalled();
    await firebaseCallback(makeFirebaseUser());
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('reports backend/session errors instead of pretending the user is signed in', async () => {
    let firebaseCallback;
    mocks.firebase.onAuthStateChanged.mockImplementation((auth, callback) => {
      firebaseCallback = callback;
      return () => {};
    });
    fetchMock.mockResolvedValue(
      makeResponse(401, {
        error: { code: 'UNAUTHENTICATED', message: 'Your session has expired. Please log in again.' },
      })
    );
    const onChange = vi.fn();

    subscribeToAuthState(onChange);
    await firebaseCallback(makeFirebaseUser());

    expect(onChange).toHaveBeenLastCalledWith({
      user: null,
      error: expect.objectContaining({
        code: 'UNAUTHENTICATED',
        message: 'Your session has expired. Please log in again.',
      }),
    });
    expect(getCurrentSessionUser()).toBeNull();
  });
});
