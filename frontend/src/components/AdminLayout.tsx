import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { NavLink, useNavigate, useOutletContext } from 'react-router-dom';
import { clearSession } from '../services/session';
import { Brand, Icon } from './Interface';

import { workflowEnabled } from '../evaluations/model';

const navigation = [
  ['/dashboard', 'Inicio', 'inicio'],
  ['/estudiantes', 'Estudiantes', 'personas'],
  ['/grupos', 'Grupos', 'grupo'],
  ['/cuestionarios', 'Cuestionarios', 'libro'],
  ['/banco-preguntas', 'Banco de preguntas', 'preguntas'],
  ...(workflowEnabled ? [['/seguimiento', 'Seguimiento', 'grafica'] as const] : []),
  ['/asignaciones', 'Asignaciones', 'asignar'],
  ['/resultados', 'Resultados y reportes', 'grafica'],
  ['/perfil', 'Perfil', 'perfil'],
] as const;

export function AdminLayout({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const user = useOutletContext<{ nombre: string }>();
  const [compact, setCompact] = useState(false);
  const [open, setOpen] = useState(false);
  const drawer = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  function dismiss() {
    setOpen(false);
    menuButton.current?.focus();
  }
  useEffect(() => {
    if (!open) return;
    drawer.current?.querySelector('a')?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  return (
    <div className={`shell ${compact ? 'is-compact' : ''}`}>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      {open && (
        <button
          type="button"
          className="mobile-overlay mobile-menu"
          onClick={dismiss}
          aria-label="Cerrar menú"
          tabIndex={-1}
        />
      )}
      <aside ref={drawer} id="nav-admin" className={`sidebar ${open ? 'is-open' : ''}`}>
        <Brand compact={compact && !open} />
        <nav aria-label="Navegación administrativa">
          {navigation.map(([path, name, icon]) => (
            <NavLink
              end={path === '/dashboard'}
              to={path}
              onClick={() => setOpen(false)}
              key={path}
              aria-label={name}
              title={compact ? name : undefined}
            >
              <Icon name={icon} />
              {(!compact || open) && <span>{name}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button
            type="button"
            className="side-action"
            aria-label="Cerrar sesión"
            onClick={() => {
              clearSession();
              void navigate('/', { replace: true });
            }}
          >
            <Icon name="salir" />
            {(!compact || open) && 'Cerrar sesión'}
          </button>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="topbar">
          <button
            type="button"
            className="button mobile-menu"
            ref={menuButton}
            aria-expanded={open}
            aria-controls="nav-admin"
            onClick={() => setOpen(!open)}
          >
            <Icon name="menu" /> Menú
          </button>
          <button
            type="button"
            className="button desktop-collapse"
            aria-expanded={!compact}
            aria-controls="nav-admin"
            onClick={() => setCompact(!compact)}
            aria-label={compact ? 'Ampliar menú' : 'Contraer menú'}
          >
            <Icon name="menu" />
          </button>
          <div className="topbar-account">
            <span className="avatar">
              <Icon name="perfil" size={17} />
            </span>
            <div>
              <strong>{user?.nombre ?? 'Cuenta administrativa'}</strong>
              <span>Administración</span>
            </div>
          </div>
        </header>
        <main id="contenido" className="content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
