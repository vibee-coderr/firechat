/**
 * Firebase (Firebase JavaScript SDK) initialization.
 *
 * Reads configuration from Vite env vars (`import.meta.env.VITE_*`).
 * Fill these in `frontend/.env` (copy `frontend/.env.example`). Firebase
 * values are EMPTY placeholders in this repo; nothing is generated.
 *
 * Only Firebase Authentication is used. Firebase Storage / Analytics are
 * not required. React never reads or writes Firestore chat data; all chat
 * access goes through FastAPI.
 */

import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

const env = import.meta.env;

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: env.VITE_FIREBASE_APP_ID ?? '',
};

/** Env vars that must be non-empty for Firebase Auth to work. */
export const REQUIRED_FIREBASE_ENV_VARS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
];

export function getMissingFirebaseConfig() {
  return REQUIRED_FIREBASE_ENV_VARS.filter((name) => {
    const value = env[name];
    return value === undefined || value === null || String(value).trim() === '';
  });
}

export const missingFirebaseConfig = getMissingFirebaseConfig();
export const isFirebaseConfigured = missingFirebaseConfig.length === 0;

export const firebaseConfigError = isFirebaseConfigured
  ? null
  : `Firebase is not configured. Fill in these environment variables in ` +
    `frontend/.env (copy frontend/.env.example): ${missingFirebaseConfig.join(', ')}. ` +
    `Get the values from Firebase Console > Project settings > General > ` +
    `Your apps > Web app. Do not commit real credentials.`;

let app = null;
let auth = null;

if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
}

export { app, auth };
export default app;
