/**
 * Re-export Firebase initialization from `src/firebase.js`.
 *
 * The required service file `services/firebase.js` is provided for clarity;
 * the canonical initialization lives in `src/firebase.js`.
 */

export {
  app,
  auth,
  firebaseConfig,
  firebaseConfigError,
  isFirebaseConfigured,
  missingFirebaseConfig,
  getMissingFirebaseConfig,
  REQUIRED_FIREBASE_ENV_VARS,
} from '../firebase.js';

export { default } from '../firebase.js';
