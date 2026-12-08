import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

const icons = {
  inicio: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  libro: 'M5 4h13a1 1 0 0 1 1 1v15H6a2 2 0 0 1 0-4h13 M5 4v13 M9 8h6 M9 11h6',
  personas:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 15a4 4 0 0 1 5 4v2 M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M16 4a4 4 0 0 1 0 7',
  grupo: 'M4 21V7l8-4 8 4v14 M2 21h20 M9 21v-5h6v5 M9 9h.01 M15 9h.01 M9 12h.01 M15 12h.01',
  asignar: 'M9 4h-4v17h14V4h-4 M9 3h6v4H9z M8 14l3 3 5-6',
  grafica: 'M3 3v18h18 M8 16v-4 M13 16V8 M18 16V5',
  salir: 'M10 17l5-5-5-5 M15 12H3 M12 3h8v18h-8',
  flecha: 'M4 12h15 M13 6l6 6-6 6',
  volver: 'M20 12H5 M11 6l-6 6 6 6',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  buscar: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M15 15l5 5',
  reloj: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2',
  ojo: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  cerrado:
    'M3 3l18 18 M7 7c-3 2-5 5-5 5s4 7 10 7c2 0 4-1 5-2 M10 5h2c6 0 10 7 10 7a13 13 0 0 1-2 3',
  perfil: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2',
  check: 'M4 12l5 5L20 6',
  preguntas: 'M7 3h10l3 3v15H4V3z M8 9h8 M8 13h8 M8 17h5',
} as const;

export function Icon({ name, size = 20 }: { name: keyof typeof icons; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true">
        <Icon name="libro" size={21} />
      </span>
      {!compact && (
        <span>
          <strong>Evaluaciones ULEAM</strong>
          <small>Orientación y bienestar</small>
        </span>
      )}
    </div>
  );
}

export function PageTitle({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

export function Notice({
  children,
  kind = 'info',
}: {
  children: ReactNode;
  kind?: 'info' | 'error' | 'success';
}) {
  return (
    <div className={`notice notice-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="panel empty">
      <span className="symbol">
        <Icon name="libro" />
      </span>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Confirm({
  title,
  children,
  confirm,
  onClose,
  onConfirm,
  busy = false,
}: {
  title: string;
  children: ReactNode;
  confirm: string;
  onClose: () => void;
  onConfirm: () => void;
  busy?: boolean;
}) {
  const element = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const dialog = element.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={element}
      aria-labelledby={heading}
      className="dialog"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 id={heading}>{title}</h2>
      <div className="dialog-body">{children}</div>
      <div className="actions">
        <button className="button" autoFocus disabled={busy} onClick={onClose}>
          Cancelar
        </button>
        <button className="button button-primary" disabled={busy} onClick={onConfirm}>
          {busy ? 'Procesando…' : confirm}
        </button>
      </div>
    </dialog>
  );
}
