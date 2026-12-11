import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { isAxiosError } from 'axios';
import api from '../services/api';
import { saveSession } from '../services/session';
import type { LoginResponse } from '../types';
import { Brand, Icon, Notice } from '../components/Interface';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post<LoginResponse>('/auth/login', {
        email: email.trim(),
        password,
      });
      saveSession(data.token);
      void navigate(data.usuario.rol === 'admin' ? '/dashboard' : '/test', { replace: true });
    } catch (failure: unknown) {
      setVisible(false);
      const status = isAxiosError(failure) ? failure.response?.status : undefined;
      if (status === 429) {
        setError('Se alcanzó el límite de intentos. Espera antes de volver a intentarlo.');
      } else if (status === 503) {
        setError('El servicio aún no está disponible. Espera y vuelve a iniciar sesión.');
      } else {
        setError('No se pudo iniciar sesión. Verifica tus datos o vuelve a intentarlo.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-intro" aria-labelledby="institution-title">
        <Brand />
        <div className="login-title">
          <h1 id="institution-title">Orientación y bienestar</h1>
          <p>
            Portal de evaluación y orientación vocacional de la Universidad Laica Eloy Alfaro de
            Manabí.
          </p>
        </div>
        <footer>Universidad Laica Eloy Alfaro de Manabí</footer>
      </section>
      <section className="login-panel" aria-labelledby="login-title">
        <form className="login-form" onSubmit={authenticate} aria-busy={busy}>
          <div>
            <h2 id="login-title">Iniciar sesión</h2>
            <p className="quiet">Ingresa con tu cuenta de la plataforma.</p>
          </div>
          {error && <Notice kind="error">{error}</Notice>}
          <label className="field">
            <span>Correo electrónico</span>
            <input
              className="input"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={busy}
            />
          </label>
          <div className="field">
            <label className="label" htmlFor="password">
              Contraseña
            </label>
            <div className="login-secret">
              <input
                id="password"
                className="input"
                type={visible ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={busy}
              />
              <button
                type="button"
                className="button"
                aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                onClick={() => setVisible(!visible)}
              >
                <Icon name={visible ? 'cerrado' : 'ojo'} />
              </button>
            </div>
          </div>
          <button type="submit" className="button button-primary" disabled={busy}>
            {busy ? 'Verificando…' : 'Iniciar sesión'}
            <Icon name="flecha" size={17} />
          </button>
        </form>
      </section>
    </main>
  );
}
