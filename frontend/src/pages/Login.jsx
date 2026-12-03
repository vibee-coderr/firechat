import { useState } from 'react';
import AuthForm from '../components/AuthForm.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { MessageCircle } from 'lucide-react';

export default function Login({ onSwitchToRegister }) {
  const { login, syncError } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(email, password) {
    setLoading(true);
    setError(null);
    try {
      await login(email, password);
    } catch (err) {
      setError(friendlyAuthError(err));
      throw err; // also let AuthForm show; we re-throw after clearing
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreen>
      <AuthForm
        mode="login"
        onSubmit={async (email, password) => {
          // swallow re-thrown error; `error` state already shows it
          try {
            await handleSubmit(email, password);
          } catch {
            /* handled */
          }
        }}
        loading={loading}
        error={error || syncError}
        onSwitchMode={onSwitchToRegister}
      />
    </AuthScreen>
  );
}

export function AuthScreen({ children }) {
  return (
    <div className="flex min-h-full items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-card">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-soft">
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-lg font-bold tracking-tight text-slate-900">FireChat</span>
        </div>
        {children}
      </div>
    </div>
  );
}

export function friendlyAuthError(err) {
  const code = err?.code || '';
  const map = {
    'auth/invalid-email': 'That email address looks invalid.',
    'auth/user-disabled': 'This account has been disabled.',
    'auth/user-not-found': 'No account found with that email.',
    'auth/wrong-password': 'Incorrect password. Please try again.',
    'auth/invalid-credential': 'Incorrect email or password.',
    'auth/too-many-requests': 'Too many attempts. Please try again later.',
    'auth/network-request-failed': 'Network error. Check your connection.',
    'auth/email-already-in-use': 'An account already exists with that email.',
    'auth/weak-password': 'Password is too weak. Use at least 6 characters.',
    'auth/operation-not-allowed': 'Email/password sign-in is not enabled in Firebase.',
    'auth/configuration-not-found': 'Firebase Auth is not configured. Check frontend/.env.',
  };
  return map[code] || err?.message || 'Authentication failed. Please try again.';
}
