import { clearSession } from '../services/session';
import { Link, useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Brand, Icon } from './Interface';

export function StudentLayout({ children, canLeave }: { children: ReactNode; canLeave?: () => boolean }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen">
      <a className="skip-link" href="#evaluaciones">
        Saltar al contenido
      </a>
      <header className="topbar">
        <Link to="/test" aria-label="Mis evaluaciones" onClick={(event) => { if (canLeave && !canLeave()) event.preventDefault(); }}>
          <Brand />
        </Link>
        <button
          type="button"
          className="button"
          aria-label="Cerrar sesión"
          onClick={() => {
            if (canLeave && !canLeave()) return;
            clearSession();
            void navigate('/', { replace: true });
          }}
        >
          <Icon name="salir" size={17} /> <span className="hidden sm:inline">Cerrar sesión</span>
        </button>
      </header>
      <main className="content max-w-5xl!" id="evaluaciones" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
