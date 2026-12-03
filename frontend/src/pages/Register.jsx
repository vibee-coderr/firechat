import { useState } from 'react';
import AuthForm from '../components/AuthForm.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { AuthScreen, friendlyAuthError } from './Login.jsx';

export default function Register({ onSwitchToLogin }) {
  const { register, syncError } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(email, password) {
    setLoading(true);
    setError(null);
    try {
      await register(email, password);
    } catch (err) {
      setError(friendlyAuthError(err));
      throw err;
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreen>
      <AuthForm
        mode="register"
        onSubmit={async (email, password) => {
          try {
            await handleSubmit(email, password);
          } catch {
            /* handled */
          }
        }}
        loading={loading}
        error={error || syncError}
        onSwitchMode={onSwitchToLogin}
      />
    </AuthScreen>
  );
}
