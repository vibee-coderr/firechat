/**
 * Authentication state management.
 *
 * Wraps Firebase Auth. Exposes user, loading, register/login/logout and
 * token retrieval. After a user is authenticated, it synchronizes the
 * profile with FastAPI (POST /api/users/sync); FastAPI verifies the Firebase
 * ID token and creates/updates `users/{uid}` in Firestore.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

import {
  getCurrentUser,
  loginWithEmail,
  logout as logoutUser,
  onAuthChange,
  registerWithEmail,
} from '../services/authService.js';
import { syncUser, getApiErrorMessage } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState(null);

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthChange(async (firebaseUser) => {
      if (!active) return;
      setUser(firebaseUser);

      if (firebaseUser) {
        // Synchronize profile with FastAPI. FastAPI verifies the token.
        try {
          await syncUser();
          if (active) setSyncError(null);
        } catch (error) {
          if (active) setSyncError(getApiErrorMessage(error));
        }
      } else {
        setSyncError(null);
      }

      if (active) setLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const register = useCallback(async (email, password) => {
    setSyncError(null);
    return registerWithEmail(email, password);
    // onAuthStateChanged fires -> syncUser() runs.
  }, []);

  const login = useCallback(async (email, password) => {
    setSyncError(null);
    return loginWithEmail(email, password);
  }, []);

  const logout = useCallback(async () => {
    await logoutUser();
    // onAuthStateChanged fires with null -> clears user.
  }, []);

  const getIdToken = useCallback(
    (forceRefresh = false) =>
      getCurrentUser()?.getIdToken(forceRefresh) ?? Promise.resolve(null),
    []
  );

  const value = {
    user,
    loading,
    syncError,
    register,
    login,
    logout,
    getIdToken,
    syncUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an <AuthProvider>.');
  }
  return context;
}

export default AuthContext;
