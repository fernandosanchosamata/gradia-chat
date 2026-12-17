import { useState } from 'react';
import type { FormEvent } from 'react';
import { supabase, supabaseConfigError } from '../../api/supabase';

interface LoginFormProps {
  onLoggedIn: () => void;
}

export function LoginForm({ onLoggedIn }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Introduce correo y contraseña.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError('Credenciales inválidas.');
        return;
      }
      setPassword('');
      onLoggedIn();
    } catch {
      setError('No se pudo iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="card auth-card">
      <h1>gradIA chat</h1>
      <p className="muted">Acceso al CRM de pruebas con datos sintéticos.</p>

      {supabaseConfigError ? (
        <p className="error" role="alert">
          {supabaseConfigError}
        </p>
      ) : null}

      <form onSubmit={(event) => void handleSubmit(event)}>
        <label>
          Correo
          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={submitting || Boolean(supabaseConfigError)}
            required
          />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={submitting || Boolean(supabaseConfigError)}
            required
          />
        </label>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <button type="submit" disabled={submitting || Boolean(supabaseConfigError)}>
          {submitting ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  );
}
