import { useEffect, useState } from 'react';
import { AdminLayout } from '../components/AdminLayout';
import { Empty, Notice, PageTitle } from '../components/Interface';
import api from '../services/api';
import { message, stateLabels } from '../evaluations/model';
import type { State } from '../evaluations/model';

interface Row {
  studentId: number;
  testId: number;
  estudiante: string;
  cuestionario: string;
  grupo: string | null;
  estado: State;
  versionIntento: number | null;
  porcentaje: number;
  respondidas: number;
  total: number;
  iniciadoEn: string | null;
  actualizadoEn: string | null;
  finalizadoEn: string | null;
  intentos: number;
}
interface History {
  id: string;
  versionPublicada: number | null;
  iniciadoEn: string;
  fechaFinalizacion: string | null;
  resultadoId: number | null;
  adminId: number | null;
  motivo: string | null;
}
interface Response {
  data: Row[];
  totales: Record<string, number>;
  limit: number;
}
const date = (value: string | null) => (value ? new Date(value).toLocaleString('es-EC') : '—');
const initial = { estudianteId: '', grupoId: '', testId: '', estado: '', desde: '', hasta: '' };
const criteria = {
  estudianteId: 'ID de estudiante',
  grupoId: 'ID de grupo',
  testId: 'ID de cuestionario',
  desde: 'Desde',
  hasta: 'Hasta',
};

export function EvaluationTracking() {
  const [filters, setFilters] = useState(initial);
  const [query, setQuery] = useState(initial);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Response>();
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<Row>();
  const [history, setHistory] = useState<History[]>();
  const [motivo, setMotivo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<Response>('/evaluaciones/seguimiento', {
        params: { ...Object.fromEntries(Object.entries(query).filter(([, value]) => value)), page },
        signal: controller.signal,
      })
      .then((res) => setData(res.data))
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(message(err, 'No se pudo cargar el seguimiento.'));
      });
    return () => controller.abort();
  }, [query, page, refresh]);

  const totals = data?.totales;
  const selectionPath = (row: Row, action: string) =>
    `/evaluaciones/seguimiento/${row.studentId}/${row.testId}/${action}`;
  async function open(row: Row) {
    setSelected(row);
    setHistory(undefined);
    setMotivo('');
    setBusy(true);
    try {
      setHistory((await api.get<History[]>(selectionPath(row, 'intentos'))).data);
    } catch (err) {
      setError(message(err, 'No se pudo consultar el historial.'));
    } finally {
      setBusy(false);
    }
  }
  async function apply(action: 'resolver' | 'autorizar', payload: object) {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await api.post(selectionPath(selected, action), payload);
      setStatus(
        action === 'autorizar'
          ? 'Nuevo intento autorizado para un solo uso.'
          : 'Se seleccionó el intento vigente.',
      );
      setSelected(undefined);
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(message(err, 'No se pudo completar la operación.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminLayout>
      <PageTitle title="Seguimiento de evaluaciones" />
      {status && (
        <p role="status" className="quiet">
          {status}
        </p>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      {totals && (
        <div className="record-grid mb-5">
          <div className="panel">
            Estudiantes asignados · <strong>{totals.estudiantes}</strong>
          </div>
          {(['pendiente', 'en_progreso', 'finalizado', 'agotado'] as const).map((state) => (
            <div className="panel" key={state}>
              {stateLabels[state]} · <strong>{totals[state]}</strong>
            </div>
          ))}
          <div className="panel">
            Finalización ·{' '}
            <strong>
              {totals.evaluaciones
                ? Math.round((100 * totals.finalizado) / totals.evaluaciones)
                : 0}
              %
            </strong>
          </div>
        </div>
      )}
      <form
        className="panel mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        onSubmit={(event) => {
          event.preventDefault();
          setError('');
          setPage(1);
          setQuery({ ...filters });
        }}
      >
        {(Object.entries(criteria) as Array<[keyof typeof criteria, string]>).map(([key, name]) => (
          <label className="field" key={key}>
            {name}
            <input
              className="input"
              type={key === 'desde' || key === 'hasta' ? 'date' : 'number'}
              min={1}
              value={filters[key]}
              onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
            />
          </label>
        ))}
        <label className="field">
          Estado
          <select
            className="input"
            value={filters.estado}
            onChange={(e) => setFilters({ ...filters, estado: e.target.value })}
          >
            <option value="">Todos</option>
            {Object.entries(stateLabels).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <button className="button button-primary">Aplicar filtros</button>
      </form>
      {!data && !error && <p role="status">Cargando seguimiento…</p>}
      {data?.data.length === 0 && <Empty title="Sin evaluaciones para estos filtros" />}
      {!!data?.data.length && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                {[
                  'Estudiante',
                  'Grupo',
                  'Cuestionario',
                  'Versión',
                  'Estado',
                  'Avance',
                  'Inicio',
                  'Actualización',
                  'Finalización',
                  'Intentos',
                  'Acciones',
                ].map((name) => (
                  <th scope="col" key={name}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.data.map((row) => (
                <tr key={row.studentId + ':' + row.testId}>
                  <td>{row.estudiante}</td>
                  <td>{row.grupo ?? '—'}</td>
                  <td>{row.cuestionario}</td>
                  <td>{row.versionIntento ?? '—'}</td>
                  <td>{stateLabels[row.estado]}</td>
                  <td>
                    {row.respondidas}/{row.total} · {row.porcentaje}%
                  </td>
                  <td>{date(row.iniciadoEn)}</td>
                  <td>{date(row.actualizadoEn)}</td>
                  <td>{date(row.finalizadoEn)}</td>
                  <td>{row.intentos}</td>
                  <td>
                    <button className="button" disabled={busy} onClick={() => void open(row)}>
                      Ver historial
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && (
        <div className="actions my-4">
          <button className="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
            Anterior
          </button>
          <span>Página {page}</span>
          <button
            className="button"
            disabled={page * data.limit >= data.totales.filtradas}
            onClick={() => setPage(page + 1)}
          >
            Siguiente
          </button>
        </div>
      )}
      {selected && (
        <section className="panel mt-4">
          <div className="actions">
            <h2>Historial de {selected.estudiante}</h2>
            <button className="button" onClick={() => setSelected(undefined)}>
              Cerrar historial
            </button>
          </div>
          <p className="quiet">{selected.cuestionario}</p>
          {!history && !error && <p role="status">Cargando intentos…</p>}
          {history?.length === 0 && <p>Sin intentos.</p>}
          <ul className="divide-y divide-slate-200">
            {history?.map((attempt) => (
              <li className="py-3" key={attempt.id}>
                <p>
                  Inicio: {date(attempt.iniciadoEn)} · Versión{' '}
                  {attempt.versionPublicada ?? 'inicial'} ·{' '}
                  {attempt.resultadoId ? 'Resultado #' + attempt.resultadoId : 'Sin entrega'}
                </p>
                {attempt.fechaFinalizacion && <p>Finalizado: {date(attempt.fechaFinalizacion)}</p>}
                {attempt.motivo && (
                  <p>
                    Autorizado por administrador #{attempt.adminId}: {attempt.motivo}
                  </p>
                )}
                {selected.estado === 'conflicto' && (
                  <button
                    className="button"
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          '¿Seleccionar este intento como vigente y conservar el historial?',
                        )
                      )
                        void apply('resolver', { intentoId: attempt.id });
                    }}
                  >
                    Seleccionar intento vigente
                  </button>
                )}
              </li>
            ))}
          </ul>
          {['finalizado', 'agotado'].includes(selected.estado) && (
            <form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (motivo.trim() && window.confirm('¿Autorizar un nuevo intento de un solo uso?'))
                  void apply('autorizar', { motivo });
              }}
            >
              <label className="field">
                Motivo obligatorio
                <textarea
                  className="input"
                  required
                  maxLength={500}
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                />
              </label>
              <button className="button button-primary" disabled={busy}>
                Autorizar nuevo intento
              </button>
            </form>
          )}
        </section>
      )}
    </AdminLayout>
  );
}
