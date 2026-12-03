/**
 * Firebase Authentication service.
 *
 * Firebase Authentication is integrated directly in React. Registration /
 * login use Firebase Email + Password. No separate username/password
 * database is created. ID tokens are obtained via `user.getIdToken()` with
 * automatic refresh when required.
 */

import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';

import { auth } from '../firebase.js';

function requireAuth() {
  if (!auth) {
    throw new Error(
      'Firebase Auth is not initialized. Check Firebase configuration in frontend/.env.'
    );
  }
  return auth;
}

/** Register a new user with email + password. Returns Firebase User. */
export async function registerWithEmail(email, password) {
  return createUserWithEmailAndPassword(requireAuth(), email, password);
}

/** Log in an existing user with email + password. Returns Firebase User. */
export async function loginWithEmail(email, password) {
  return signInWithEmailAndPassword(requireAuth(), email, password);
}

/** Log out the current user. */
export async function logout() {
  return signOut(requireAuth());
}

/** Current Firebase user or null. */
export function getCurrentUser() {
  return auth?.currentUser ?? null;
}

/**
 * Get a Firebase ID token for the current user.
 * `forceRefresh` requests a fresh token when required (e.g. after a 401).
 */
export async function getIdToken(forceRefresh = false) {
  const user = getCurrentUser();
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}

/** Subscribe to Firebase auth state changes. Returns an unsubscribe fn. */
export function onAuthChange(callback) {
  if (!auth) {
    // Not configured; report no user. App shows setup error separately.
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}
