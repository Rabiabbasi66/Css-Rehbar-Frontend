import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  deleteAccountRequest,
  loginWithEmail,
  logoutSession,
  refreshEmailVerification,
  registerWithEmail,
  requestPasswordReset,
  resendVerificationEmail,
  signInWithGoogle,
  subscribeToAuthState,
  updateProfileSettings,
} from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [sessionCheckId, setSessionCheckId] = useState(0);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeToAuthState(({ user: nextUser, error }) => {
      if (!active) return;
      setUser(nextUser);
      setAuthError(error || null);
      setIsInitializing(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [sessionCheckId]);

  const retrySession = useCallback(() => {
    setIsInitializing(true);
    setAuthError(null);
    setSessionCheckId((value) => value + 1);
  }, []);

  const login = async (credentials) => {
    const profile = await loginWithEmail(credentials);
    setUser(profile);
    setAuthError(null);
    return profile;
  };

  const register = async (payload) => {
    const { profile, verificationEmailSent } = await registerWithEmail(payload);
    setUser(profile);
    setAuthError(null);
    return { profile, verificationEmailSent };
  };

  const loginWithGoogle = async () => {
    const profile = await signInWithGoogle();
    setUser(profile);
    setAuthError(null);
    return profile;
  };

  const requestReset = async (email) => requestPasswordReset({ email });

  const resendVerification = async () => resendVerificationEmail();

  const verifyEmail = async () => {
    const profile = await refreshEmailVerification();
    setUser(profile);
    return profile;
  };

  const logout = async () => {
    await logoutSession();
    setUser(null);
    setAuthError(null);
  };

  const updateSettings = async (settings) => {
    const profile = await updateProfileSettings(settings);
    setUser(profile);
    return profile;
  };

  const deleteAccount = async () => {
    const result = await deleteAccountRequest();
    setUser(null);
    setAuthError(null);
    return result;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isInitializing,
        authError,
        retrySession,
        login,
        register,
        loginWithGoogle,
        requestReset,
        resendVerification,
        verifyEmail,
        logout,
        updateSettings,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
