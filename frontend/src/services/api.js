/**
 * FastAPI HTTP client (Axios).
 *
 * - Attaches `Authorization: Bearer <FIREBASE_ID_TOKEN>` to every request.
 * - Firebase `getIdToken()` auto-refreshes; on HTTP 401 we force-refresh the
 *   token once and retry.
 * - The backend verifies tokens with Firebase Admin SDK; the frontend never
 *   sends a `senderId`.
 */

import axios from 'axios';
import { auth } from '../firebase.js';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

const http = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

/** Build an Authorization header from the current Firebase user. */
async function getAuthHeader(forceRefresh = false) {
  const current = auth?.currentUser;
  if (!current) return {};
  const token = await current.getIdToken(forceRefresh);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Attach a (refreshed) Firebase ID token to every request.
http.interceptors.request.use(async (config) => {
  const header = await getAuthHeader(false);
  config.headers = { ...(config.headers || {}), ...header };
  return config;
});

// On 401, force-refresh the Firebase token once and retry.
http.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error?.config || {};
    if (error?.response?.status === 401 && !original._retry) {
      original._retry = true;
      const header = await getAuthHeader(true);
      original.headers = { ...(original.headers || {}), ...header };
      return http(original);
    }
    return Promise.reject(error);
  }
);

/** Current Firebase ID token (optionally force-refreshed). */
export async function getIdToken(forceRefresh = false) {
  const current = auth?.currentUser;
  if (!current) return null;
  return current.getIdToken(forceRefresh);
}

/** POST /api/users/sync - create/synchronize the user profile. */
export async function syncUser() {
  const { data } = await http.post('/api/users/sync');
  return data;
}

/** GET /api/users - list registered users excluding the current user. */
export async function listUsers() {
  const { data } = await http.get('/api/users');
  return data;
}

/** GET /api/messages/{chatId} - chronological chat history. */
export async function getMessages(chatId, limit = 50) {
  const { data } = await http.get(`/api/messages/${encodeURIComponent(chatId)}`, {
    params: { limit },
  });
  return data;
}

/** GET /api/health - backend liveness (no auth required). */
export async function healthCheck() {
  const { data } = await http.get('/api/health');
  return data;
}

/** Normalize Axios/FastAPI errors into a readable message. */
export function getApiErrorMessage(error) {
  const detail = error?.response?.data?.detail;
  if (detail) {
    return typeof detail === 'string' ? detail : JSON.stringify(detail);
  }
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.message) return error.message;
  return 'Something went wrong. Please try again.';
}

export default http;
