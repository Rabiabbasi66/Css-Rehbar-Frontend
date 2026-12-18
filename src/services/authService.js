import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { STORAGE_KEYS } from '../config/storageKeys';
import { ApiError, apiRequest } from './apiClient';
import { getFirebaseAuth } from './firebaseClient';

/**
 * Real authentication service backed by Firebase Auth and the CSS Rehbar API.
 * Roles and email verification are stored and enforced server-side; the profile
 * returned by `/api/me` is kept in memory only and is never trusted for access.
 */

export const ROLES = {
  STUDENT: 'student',
  ADMIN: 'admin',
};

let currentSessionUser = null;

export function getCurrentSessionUser() {
  return currentSessionUser;
}

export async function getAuthToken(forceRefresh = false) {
  return withAuthErrors(async () => {
    const auth = getFirebaseAuth();
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error('Please log in to continue.');
    }
    return currentUser.getIdToken(forceRefresh);
  });
}

function setCurrentSessionUser(user) {
  currentSessionUser = user || null;
}

const AUTH_ERROR_MESSAGES = {
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/user-disabled': 'This account has been disabled. Please contact support.',
  'auth/user-not-found': 'Incorrect email or password.',
  'auth/wrong-password': 'Incorrect email or password.',
  'auth/email-already-in-use': 'An account with this email already exists. Try logging in instead.',
  'auth/weak-password': 'Password is too weak. Use at least 8 characters.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
  'auth/network-request-failed': 'Network error. Check your internet connection and try again.',
  'auth/popup-closed-by-user': 'Google sign-in was cancelled.',
  'auth/cancelled-popup-request': 'Google sign-in was cancelled.',
  'auth/popup-blocked': 'Your browser blocked the Google sign-in popup. Allow popups and try again.',
  'auth/unauthorized-domain':
    'This website domain is not authorized for Google sign-in in Firebase.',
  'auth/operation-not-allowed': 'This sign-in method is not enabled for the project.',
  'auth/requires-recent-login': 'Please log in again and retry this action.',
  'auth/internal-error': 'The sign-in service is temporarily unavailable. Please try again.',
};

function toFriendlyError(error) {
  if (error instanceof ApiError) return error;
  const code = error?.code;
  if (code && AUTH_ERROR_MESSAGES[code]) {
    const friendly = new Error(AUTH_ERROR_MESSAGES[code]);
    friendly.code = code;
    return friendly;
  }
  if (error instanceof Error && error.message && !String(code || '').startsWith('auth/')) {
    return error;
  }
  return new Error('Something went wrong while signing in. Please try again.');
}

async function withAuthErrors(operation) {
  try {
    return await operation();
  } catch (error) {
    throw toFriendlyError(error);
  }
}

async function loadProfile(firebaseUser) {
  const token = await firebaseUser.getIdToken();
  const profile = await apiRequest('/api/me', { token });
  setCurrentSessionUser(profile);
  return profile;
}

function clearLocalStudyData() {
  try {
    Object.values(STORAGE_KEYS).forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignore storage errors in restricted browsers
  }
}

export function subscribeToAuthState(onChange) {
  let auth;
  try {
    auth = getFirebaseAuth();
  } catch (error) {
    setCurrentSessionUser(null);
    onChange({ user: null, error: toFriendlyError(error) });
    return () => {};
  }

  let active = true;
  const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
    if (!active) return;
    if (!firebaseUser) {
      setCurrentSessionUser(null);
      onChange({ user: null, error: null });
      return;
    }
    try {
      const profile = await loadProfile(firebaseUser);
      if (active) onChange({ user: profile, error: null });
    } catch (error) {
      if (!active) return;
      setCurrentSessionUser(null);
      onChange({ user: null, error: toFriendlyError(error) });
    }
  });

  return () => {
    active = false;
    unsubscribe();
  };
}

export async function loginWithEmail({ email, password }) {
  const normalizedEmail = (email || '').trim().toLowerCase();
  if (!normalizedEmail || !password) {
    throw new Error('Email and password are required.');
  }

  return withAuthErrors(async () => {
    const auth = getFirebaseAuth();
    const credential = await signInWithEmailAndPassword(auth, normalizedEmail, password);
    return loadProfile(credential.user);
  });
}

export async function registerWithEmail({ name, email, password }) {
  const cleanName = (name || '').trim();
  const normalizedEmail = (email || '').trim().toLowerCase();
  if (!cleanName || !normalizedEmail || (password || '').length < 8) {
    throw new Error('Please provide a valid name, email, and 8+ character password.');
  }

  return withAuthErrors(async () => {
    const auth = getFirebaseAuth();
    const credential = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
    await updateProfile(credential.user, { displayName: cleanName });
    // Refresh the ID token so the backend receives the new display name and claims.
    await credential.user.getIdToken(true);

    let verificationEmailSent = true;
    try {
      await sendEmailVerification(credential.user);
    } catch {
      verificationEmailSent = false;
    }

    const profile = await loadProfile(credential.user);
    return { profile, verificationEmailSent };
  });
}

export async function signInWithGoogle() {
  return withAuthErrors(async () => {
    const auth = getFirebaseAuth();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const credential = await signInWithPopup(auth, provider);
    return loadProfile(credential.user);
  });
}

export async function requestPasswordReset({ email }) {
  const normalizedEmail = (email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    throw new Error('Please enter your registered email address.');
  }

  return withAuthErrors(async () => {
    const auth = getFirebaseAuth();
    try {
      await sendPasswordResetEmail(auth, normalizedEmail);
    } catch (error) {
      // Do not reveal whether an account exists for this email.
      if (error?.code !== 'auth/user-not-found') throw error;
    }
    return { sent: true, email: normalizedEmail };
  });
}

export async function resendVerificationEmail() {
  return withAuthErrors(async () => {
    const auth = getFirebaseAuth();
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error('No signed-in user found. Please log in again.');
    }
    if (currentUser.emailVerified) {
      const profile = await loadProfile(currentUser);
      return { sent: false, alreadyVerified: true, email: profile.email };
    }
    await sendEmailVerification(currentUser);
    return { sent: true, email: currentUser.email || '' };
  });
}

export async function refreshEmailVerification() {
  return withAuthErrors(async () => {
    const auth = getFirebaseAuth();
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error('No signed-in user found. Please log in again.');
    }
    await currentUser.reload();
    const refreshedUser = auth.currentUser || currentUser;
    await refreshedUser.getIdToken(true);
    return loadProfile(refreshedUser);
  });
}

export async function logoutSession() {
  const auth = getFirebaseAuth();
  await signOut(auth);
  setCurrentSessionUser(null);
  return { signedOut: true };
}

export async function updateProfileSettings(settings) {
  const attemptYear = String(settings?.attemptYear ?? '').trim();
  const dailyHours = String(settings?.dailyHours ?? '').trim();
  if (!/^\d{4}$/.test(attemptYear)) {
    throw new Error('Enter a valid 4-digit attempt year.');
  }
  const hours = Number(dailyHours);
  if (!/^\d{1,2}$/.test(dailyHours) || hours < 1 || hours > 16) {
    throw new Error('Daily study hours must be a whole number between 1 and 16.');
  }

  return withAuthErrors(async () => {
    const auth = getFirebaseAuth();
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error('No signed-in user found. Please log in again.');
    }
    const token = await currentUser.getIdToken();
    const profile = await apiRequest('/api/me/settings', {
      method: 'PATCH',
      token,
      body: { attemptYear, dailyHours: String(hours) },
    });
    setCurrentSessionUser(profile);
    return profile;
  });
}

export async function deleteAccountRequest() {
  const auth = getFirebaseAuth();
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('No signed-in user found. Please log in again.');
  }

  let token;
  try {
    token = await currentUser.getIdToken();
  } catch (error) {
    if (error?.code === 'auth/user-not-found') {
      clearLocalStudyData();
      setCurrentSessionUser(null);
      return { deleted: true };
    }
    throw toFriendlyError(error);
  }

  let result;
  try {
    result = await apiRequest('/api/me', { method: 'DELETE', token });
  } catch (error) {
    // Partial or complete failures keep the Firebase session and local data so the
    // user can safely retry the same delete action.
    throw toFriendlyError(error);
  }

  clearLocalStudyData();
  setCurrentSessionUser(null);
  try {
    await signOut(auth);
  } catch {
    // The server account is already deleted; finish clearing the local session.
  }
  return result?.deleted ? result : { deleted: true };
}
