/**
 * FireChat root.
 *
 * - If Firebase config is missing, show a clear setup error (which values
 *   to fill) instead of rendering a broken app.
 * - AuthProvider manages Firebase auth state + profile sync.
 * - Unauthenticated -> Login / Register. Authenticated -> ChatDashboard.
 * - No React Router; simple state-based view switching keeps it beginner-friendly.
 */

import { useState } from 'react';
import { AlertTriangle, MessageCircle } from 'lucide-react';

import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { firebaseConfigError } from './firebase.js';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import ChatDashboard from './pages/ChatDashboard.jsx';
import LoadingSpinner from './components/LoadingSpinner.jsx';

function FirebaseSetupError({ message }) {
  return (
    <div className="flex min-h-full items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-amber-200 bg-white p-8 shadow-card">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="text-lg font-bold text-slate-900">Firebase setup required</h1>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-600">{message}</p>
        <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-sm text-slate-600">
          <li>
            Copy <code className="rounded bg-slate-100 px-1">frontend/.env.example</code> to{' '}
            <code className="rounded bg-slate-100 px-1">frontend/.env</code>.
          </li>
          <li>
            Fill in your Firebase web app values (Firebase Console &gt; Project
            settings &gt; General &gt; Your apps &gt; Web app).
          </li>
          <li>Restart the frontend dev server.</li>
        </ol>
      </div>
    </div>
  );
}

function FullScreenLoader() {
  return (
    <div className="flex min-h-full items-center justify-center bg-slate-50">
      <div className="flex flex-col items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white">
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
        </span>
        <LoadingSpinner label="Loading FireChat…" />
      </div>
    </div>
  );
}

function AppContent() {
  const { user, loading } = useAuth();
  const [authView, setAuthView] = useState('login'); // 'login' | 'register'

  if (loading) return <FullScreenLoader />;

  if (!user) {
    return authView === 'login' ? (
      <Login onSwitchToRegister={() => setAuthView('register')} />
    ) : (
      <Register onSwitchToLogin={() => setAuthView('login')} />
    );
  }

  return <ChatDashboard />;
}

export default function App() {
  if (firebaseConfigError) {
    return <FirebaseSetupError message={firebaseConfigError} />;
  }

  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
