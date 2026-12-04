import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminLayout } from '../components/AdminLayout';
import { Icon, Notice, PageTitle } from '../components/Interface';
import api from '../services/api';

const metrics = [
  ['estudiantes', 'Estudiantes', 'personas'],
  ['grupos', 'Grupos', 'grupo'],
  ['cuestionarios', 'Cuestionarios', 'libro'],
  ['asignaciones', 'Asignaciones', 'asignar'],
  ['completadas', 'Intentos completados', 'check'],
  ['resultados', 'Resultados registrados', 'grafica'],
] as const;

type Summary = Record<(typeof metrics)[number][0] | 'activos', number> & {
  actividad: { dia: string; total: number }[];
};

export function Dashboard() {
  const [summary, setSummary] = useState<Summary>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const control = new AbortController();
    void api
      .get<Summary>('/gestion/resumen', { signal: control.signal })
      .then(({ data }) => setSummary(data))
      .catch(() => {
        if (!control.signal.aborted) setError(true);
      });
    return () => control.abort();
  }, []);

  return (
    <AdminLayout>
      <PageTitle
        title="Resumen de evaluaciones"
        description="Consulta la actividad de la plataforma y administra los instrumentos vigentes."
      />
      <section className="overview-hero" aria-label="Administración de instrumentos">
        <div>
          <p>Cuestionarios institucionales</p>
          <h2>Administra CHASIDE y GHQ-28</h2>
          <p>
            Revisa los instrumentos vigentes, prepara borradores y consulta el historial de
            publicaciones.
          </p>
          <Link className="button" to="/cuestionarios">
            Ver cuestionarios <Icon name="flecha" size={17} />
          </Link>
        </div>
        <div className="hero-graphic" aria-hidden="true">
          <Icon name="libro" size={112} />
        </div>
      </section>
      {error && <Notice kind="error">No se pudieron cargar los indicadores.</Notice>}
      <section aria-label="Indicadores" className="metrics-grid" aria-busy={!summary && !error}>
        {metrics.map(([key, label, icon]) => (
          <article key={key} className="panel metric">
            <span className="symbol">
              <Icon name={icon} size={19} />
            </span>
            <div>
              <p>{label}</p>
              <strong>{summary ? summary[key].toLocaleString('es-EC') : '—'}</strong>
            </div>
          </article>
        ))}
      </section>
      <div className="dashboard-grid">
        <section className="panel">
          <h2>Estado de los cuestionarios</h2>
          {summary ? (
            <div className="mt-5">
              <div
                className="status-chart"
                role="img"
                aria-label={`${summary.activos} activos de ${summary.cuestionarios} cuestionarios`}
              >
                <span
                  style={{
                    width: `${summary.cuestionarios ? (summary.activos / summary.cuestionarios) * 100 : 0}%`,
                  }}
                />
              </div>
              <div className="actions mt-4">
                <span className="pill">{summary.activos} activos</span>
                <span className="pill neutral">
                  {summary.cuestionarios - summary.activos} inactivos
                </span>
              </div>
            </div>
          ) : (
            <p className="quiet mt-4">{error ? 'Estado no disponible.' : 'Cargando actividad…'}</p>
          )}
        </section>
        <section className="panel">
          <h2>Accesos rápidos</h2>
          <div className="quick-links">
            <Link to="/estudiantes">
              <Icon name="personas" /> Gestionar estudiantes <Icon name="flecha" size={16} />
            </Link>
            <Link to="/asignaciones">
              <Icon name="asignar" /> Revisar asignaciones <Icon name="flecha" size={16} />
            </Link>
            <Link to="/resultados">
              <Icon name="grafica" /> Consultar resultados <Icon name="flecha" size={16} />
            </Link>
          </div>
        </section>
      </div>
      {!!summary?.actividad?.length && (
        <section className="panel mt-4">
          <h2>Resultados registrados en los últimos 7 días</h2>
          <p className="quiet mt-1">Días con actividad registrada, en UTC.</p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {summary.actividad.map(({ dia, total }) => (
              <li className="actions justify-between" key={dia}>
                <time dateTime={dia}>{dia}</time>
                <span className="pill">
                  {total} {total === 1 ? 'resultado' : 'resultados'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </AdminLayout>
  );
}
