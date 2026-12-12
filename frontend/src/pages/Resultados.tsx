import { useEffect, useState } from 'react';
import { AdminLayout } from '../components/AdminLayout';
import { Empty, Notice, PageTitle } from '../components/Interface';
import api from '../services/api';
import type { GHQ28Result, ResultadoData, ResultadosResponse } from '../types';

const date = (value: string) =>
  new Date(value).toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' });
const instrument = (result: ResultadoData) =>
  result.tipo === 'GHQ28' ? 'GHQ-28' : (result.tipo ?? 'Sin instrumento');
const version = (result: ResultadoData) =>
  result.versionPublicada == null ? 'Sin versión registrada' : `Versión ${result.versionPublicada}`;
const dimensions = [
  ['psicosomaticos', 'Síntomas psicosomáticos'],
  ['ansiedad', 'Ansiedad'],
  ['disfuncionSocial', 'Disfunción social'],
  ['depresion', 'Depresión'],
] as const;

function ResultDetail({ result }: { result: ResultadoData }) {
  const profile = result.perfilVocacional;
  const chartMax = Array.isArray(profile)
    ? Math.max(
        1,
        ...profile.map(({ puntosInteres, puntosAptitud }) => puntosInteres + puntosAptitud),
      )
    : 1;
  return (
    <article className="panel result-print" aria-label="Detalle de resultado">
      <h2>{result.testNombre}</h2>
      <p className="quiet mt-2">
        {result.estudiante} · {date(result.fechaFinalizacion)} · {version(result)}
      </p>
      {result.resumenPersonalizado ? (
        <p className="mt-3">{result.resumenPersonalizado.puntuado
          ? `Puntaje: ${result.resumenPersonalizado.obtenido} / ${result.resumenPersonalizado.maximo}`
          : 'Cuestionario sin puntuación.'}</p>
      ) : !profile ? (
        <p className="quiet mt-3">No hay puntuaciones registradas.</p>
      ) : Array.isArray(profile) ? (
        <div className="table-wrap mt-4">
          <table className="data-table">
            <caption className="text-left mb-2 font-semibold">
              Puntuaciones por área vocacional{' '}
              <span className="quiet font-normal">
                · Verde oscuro: intereses · Verde claro: aptitudes
              </span>
            </caption>
            <thead>
              <tr>
                <th scope="col">Área</th>
                <th scope="col">Intereses</th>
                <th scope="col">Aptitudes</th>
                <th scope="col">Total</th>
                <th scope="col">Distribución de 0 a {chartMax}</th>
              </tr>
            </thead>
            <tbody>
              {[...profile]
                .sort((a, b) => 'CHASIDE'.indexOf(a.letra) - 'CHASIDE'.indexOf(b.letra))
                .map((item) => (
                  <tr key={item.letra}>
                    <th scope="row">{item.areaNombre}</th>
                    <td>{item.puntosInteres}</td>
                    <td>{item.puntosAptitud}</td>
                    <td>{item.puntuacionTotal}</td>
                    <td>
                      <div className="progress area-progress" aria-hidden="true">
                        <span style={{ width: `${(item.puntosInteres / chartMax) * 100}%` }} />
                        <span style={{ width: `${(item.puntosAptitud / chartMax) * 100}%` }} />
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <section className="mt-4" aria-label="Puntuaciones por dimensión">
          <p className="font-semibold">Puntuación total {profile.total} de 28</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {dimensions.map(([key, label]) => {
              const value = (profile as GHQ28Result)[key];
              return (
                <div key={key}>
                  <div className="actions justify-between">
                    <strong>{label}</strong>
                    <span>{value} de 7</span>
                  </div>
                  <div className="progress mt-2" aria-hidden="true">
                    <span style={{ width: `${(Math.max(0, Math.min(7, value)) / 7) * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </article>
  );
}

function exportSpreadsheet(rows: ResultadoData[]) {
  const columns = [
    'Estudiante',
    'Cuestionario',
    'Instrumento',
    'Fecha',
    'Versión',
    'Puntuaciones registradas',
  ];
  const lines: string[][] = [
    columns,
    ...rows.map((result) => {
      const content = result.perfilVocacional;
      const custom = result.resumenPersonalizado;
      const score = custom ? (custom.puntuado ? `${custom.obtenido} / ${custom.maximo}` : 'Sin puntuación') : !content
        ? ''
        : Array.isArray(content)
          ? content
              .map(
                (row) =>
                  `${row.areaNombre}: intereses ${row.puntosInteres}, aptitudes ${row.puntosAptitud}, total ${row.puntuacionTotal}`,
              )
              .join(' · ')
          : `${dimensions.map(([key, label]) => `${label}: ${content[key]}`).join(' · ')} · Total: ${content.total}`;
      return [
        result.estudiante,
        result.testNombre,
        instrument(result),
        date(result.fechaFinalizacion),
        version(result),
        score,
      ];
    }),
  ];
  const xmlEscape = (value: string) =>
    Array.from(value)
      .filter((char) => {
        const code = char.codePointAt(0) ?? 0;
        return (
          code === 9 ||
          code === 10 ||
          code === 13 ||
          (code >= 32 && code <= 0xd7ff) ||
          (code >= 0xe000 && code <= 0xfffd) ||
          code >= 0x10000
        );
      })
      .join('')
      .replace(
        /[&<>"]/g,
        (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] ?? char,
      );
  const table = lines
    .map(
      (line) =>
        '<Row>' +
        line
          .map((cell) => `<Cell><Data ss:Type="String">${xmlEscape(cell)}</Data></Cell>`)
          .join('') +
        '</Row>',
    )
    .join('');
  const file = new Blob(
    [
      '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Resultados"><Table>',
      table,
      '</Table></Worksheet></Workbook>',
    ],
    { type: 'application/vnd.ms-excel' },
  );
  const link = document.createElement('a');
  const url = URL.createObjectURL(file);
  link.href = url;
  link.download = 'resultados-pagina.xml';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const initial = { search: '', tipo: '', fechaInicio: '', fechaFin: '' };

export function Resultados() {
  const [draft, setDraft] = useState(initial);
  const [filter, setFilter] = useState(initial);
  const [page, setPage] = useState(1);
  const [response, setResponse] = useState<{
    key: string;
    data?: ResultadosResponse;
    error?: boolean;
  }>();
  const [detail, setDetail] = useState<ResultadoData>();
  const [error, setError] = useState('');
  const key = JSON.stringify([page, filter]);
  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<ResultadosResponse>('/resultados', {
        params: {
          page,
          limit: 10,
          ...Object.fromEntries(Object.entries(filter).filter(([, value]) => value)),
        },
        signal: controller.signal,
      })
      .then(({ data }) => setResponse({ key, data }))
      .catch(() => {
        if (!controller.signal.aborted) setResponse({ key, error: true });
      });
    return () => controller.abort();
  }, [filter, page, key]);

  const data = response?.key === key ? response.data : undefined;
  const failed = response?.key === key && response.error;

  return (
    <AdminLayout>
      <PageTitle
        title="Resultados y reportes"
        description="Consulta los resultados registrados y sus puntuaciones por instrumento."
        action={
          <button
            className="button"
            disabled={!data?.data.length}
            onClick={() => data && exportSpreadsheet(data.data)}
          >
            Exportar página a Excel
          </button>
        }
      />
      <form
        className="panel grid gap-3 mb-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.fechaInicio && draft.fechaFin && draft.fechaInicio > draft.fechaFin) {
            setError('La fecha final debe ser igual o posterior a la inicial.');
            return;
          }
          setError('');
          setPage(1);
          setDetail(undefined);
          setFilter({ ...draft, search: draft.search.trim() });
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="field">
            <span>Buscar estudiante</span>
            <input
              className="input"
              value={draft.search}
              onChange={(e) => setDraft({ ...draft, search: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Instrumento</span>
            <select
              className="input"
              value={draft.tipo}
              onChange={(e) => setDraft({ ...draft, tipo: e.target.value })}
            >
              <option value="">Todos</option>
              <option value="CHASIDE">CHASIDE</option>
              <option value="GHQ28">GHQ-28</option>
              <option value="PERSONALIZADO">Personalizado</option>
            </select>
          </label>
          <label className="field">
            <span>Desde</span>
            <input
              type="date"
              className="input"
              value={draft.fechaInicio}
              onChange={(e) => setDraft({ ...draft, fechaInicio: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Hasta</span>
            <input
              type="date"
              className="input"
              value={draft.fechaFin}
              onChange={(e) => setDraft({ ...draft, fechaFin: e.target.value })}
            />
          </label>
        </div>
        <div className="actions">
          <button className="button button-primary">Aplicar filtros</button>
          <button
            type="button"
            className="button"
            onClick={() => {
              setDraft(initial);
              setFilter(initial);
              setDetail(undefined);
              setPage(1);
              setError('');
            }}
          >
            Limpiar filtros
          </button>
        </div>
      </form>
      {error && <Notice kind="error">{error}</Notice>}
      {failed ? (
        <Notice kind="error">No se pudieron cargar los resultados.</Notice>
      ) : !data ? (
        <Notice>Cargando resultados…</Notice>
      ) : !data.data.length ? (
        <Empty title="No se encontraron resultados">
          Cambia los filtros para ampliar la búsqueda.
        </Empty>
      ) : (
        <section className="panel">
          <div
            className="table-wrap"
            tabIndex={0}
            aria-label="Tabla de resultados con desplazamiento"
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Estudiante</th>
                  <th scope="col">Instrumento</th>
                  <th scope="col">Fecha</th>
                  <th scope="col">Versión</th>
                  <th scope="col">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((result) => (
                  <tr key={result.id}>
                    <td>{result.estudiante}</td>
                    <td>{instrument(result)}</td>
                    <td>{date(result.fechaFinalizacion)}</td>
                    <td>{version(result)}</td>
                    <td>
                      <button className="button" onClick={() => setDetail(result)}>
                        Ver resultado
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions mt-4">
            <button
              className="button"
              disabled={page <= 1}
              onClick={() => {
                setPage(page - 1);
                setDetail(undefined);
              }}
            >
              Anterior
            </button>
            <span className="quiet">
              Página {page} de {data.totalPages} · {data.total} resultados
            </span>
            <button
              className="button"
              disabled={page >= data.totalPages}
              onClick={() => {
                setPage(page + 1);
                setDetail(undefined);
              }}
            >
              Siguiente
            </button>
          </div>
        </section>
      )}
      {detail && (
        <section className="print-section mt-5">
          <div className="actions mb-3 print:hidden">
            <button className="button button-primary" onClick={() => window.print()}>
              Imprimir o guardar PDF
            </button>
            <button className="button" onClick={() => setDetail(undefined)}>
              Cerrar detalle
            </button>
          </div>
          <ResultDetail result={detail} />
        </section>
      )}
    </AdminLayout>
  );
}
