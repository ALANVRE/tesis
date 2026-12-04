import { useEffect, useState } from 'react';
import { Navigate, Outlet, useNavigate } from 'react-router-dom';
import { TestProvider } from '../context/TestContext';
import api from '../services/api';
import { clearSession, getToken, getTokenExpiration } from '../services/session';

type Role = 'admin' | 'student';

export const PrivateRoute = ({ role }: { role: Role }) => {
  const navigate = useNavigate();
  const token = getToken();
  const expiresAt = token ? getTokenExpiration(token) : null;
  const [verified, setVerified] = useState<{ token: string; role: Role }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!token || expiresAt === null || expiresAt <= Date.now()) {
      clearSession();
      void navigate('/', { replace: true });
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      clearSession();
      void navigate('/', { replace: true });
    }, Math.min(expiresAt - Date.now(), 2_147_483_647));

    void api.get<{ rol: Role }>('/auth/me', { signal: controller.signal })
      .then(({ data }) => setVerified({ token, role: data.rol }))
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [expiresAt, navigate, token]);

  if (!token || expiresAt === null) return null;
  if (failed) return <p role="alert">No se pudo verificar la sesión. <a href="/">Volver al inicio</a></p>;
  if (verified?.token !== token) return <p role="status">Verificando sesión…</p>;
  if (verified.role !== role) {
    return <Navigate to={verified.role === 'admin' ? '/dashboard' : '/test'} replace />;
  }

  return (
    <TestProvider key={token} role={role}>
      <Outlet />
    </TestProvider>
  );
};
