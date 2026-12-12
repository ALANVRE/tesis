import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { TestProvider } from '../context/TestContext';
import api from '../services/api';
import { clearSession, getToken, getTokenExpiration } from '../services/session';

type Role = 'admin' | 'student';
type Identity = { nombre: string; email: string; rol: Role };

export const PrivateRoute = ({ role }: { role: Role }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const token = getToken();
  const expiresAt = token ? getTokenExpiration(token) : null;
  const [verified, setVerified] = useState<{ token: string; identity: Identity }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!token || expiresAt === null || expiresAt <= Date.now()) {
      clearSession();
      void navigate('/', { replace: true });
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        clearSession();
        void navigate('/', { replace: true });
      },
      Math.min(expiresAt - Date.now(), 2_147_483_647),
    );

    void api
      .get<Identity>('/auth/me', { signal: controller.signal })
      .then(({ data }) => setVerified({ token, identity: data }))
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [expiresAt, navigate, token]);

  useEffect(() => {
    const root = document.getElementById('root');
    const hide = () => {
      if (root) root.hidden = true;
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', restore);
    return () => {
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', restore);
    };
  }, []);

  if (!token || expiresAt === null) return null;
  if (failed)
    return (
      <p role="alert">
        No se pudo verificar la sesión. <a href="/">Volver al inicio</a>
      </p>
    );
  if (verified?.token !== token) return <p role="status">Verificando sesión…</p>;
  if (verified.identity.rol !== role) {
    return <Navigate to={verified.identity.rol === 'admin' ? '/dashboard' : '/test'} replace />;
  }

  const needsTests =
    role === 'student' ||
    /^\/(?:cuestionarios|banco-preguntas|asignaciones)(?:\/|$)/i.test(pathname);
  return (
    <TestProvider key={`${token}:${needsTests}`} role={role} enabled={needsTests}>
      <Outlet context={verified.identity} />
    </TestProvider>
  );
};
