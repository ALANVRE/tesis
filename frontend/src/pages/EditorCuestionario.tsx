import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { AdminLayout } from '../components/AdminLayout';
import { Confirm, Empty, Icon, Notice, PageTitle } from '../components/Interface';
import api from '../services/api';
import { useTests } from '../context/TestContext';
import type { Test } from '../types';

type Question = {
  id?: number | null;
  texto: string;
  opciones: string[];
  area: string;
  tipo: string;
};
type Content = {
  nombre: string;
  descripcion: string;
  instrucciones: string;
  activo: boolean;
  preguntas: Question[];
};
type History = {
  numero: number;
  publicadoEn: string | null;
  responsable: string | null;
  resumen: string;
};
type Edition = {
  test: Test;
  current: Content;
  draft: { revision: string; contenido: Content } | null;
  history: History[];
  issues: string[];
};
const tabs = ['Información general', 'Preguntas', 'Vista previa', 'Versiones'] as const;

function errorText(error: unknown) {
  if (isAxiosError(error)) {
    const message: unknown = error.response?.data?.message;
    if (Array.isArray(message))
      return message
        .filter((part) => typeof part === 'string')
        .slice(0, 4)
        .join(' ');
    if (typeof message === 'string') return message;
  }
  return 'No se pudo completar la operación. Vuelve a intentarlo.';
}

function questionDifferences(before: Content, after: Content) {
  const count = Math.max(before.preguntas.length, after.preguntas.length);
  return Array.from({ length: count }, (_, index) => {
    const a = before.preguntas[index];
    const b = after.preguntas[index];
    if (!a || !b) return { index, a, b };
    return a.id !== b.id ||
      a.texto !== b.texto ||
      a.area !== b.area ||
      a.tipo !== b.tipo ||
      a.opciones.join('\0') !== b.opciones.join('\0')
      ? { index, a, b }
      : null;
  }).filter((x) => x !== null);
}

function Differences({ before, after }: { before: Content; after: Content }) {
  const q = questionDifferences(before, after);
  const attributes = [
    ['nombre', 'Nombre'],
    ['descripcion', 'Descripción'],
    ['instrucciones', 'Instrucciones'],
    ['activo', 'Estado'],
  ] as const;
  const changed = attributes.filter(([key]) => before[key] !== after[key]);
  if (!q.length && !changed.length) return <p className="quiet">Sin diferencias.</p>;
  return (
    <div className="space-y-3">
      {changed.map(([key, label]) => (
        <div key={key}>
          <strong>{label}</strong>
          <p className="quiet">
            Antes:{' '}
            {typeof before[key] === 'boolean'
              ? before[key]
                ? 'Activo'
                : 'Inactivo'
              : before[key] || 'Sin texto'}
          </p>
          <p>
            Después:{' '}
            {typeof after[key] === 'boolean'
              ? after[key]
                ? 'Activo'
                : 'Inactivo'
              : after[key] || 'Sin texto'}
          </p>
        </div>
      ))}
      {q.map(({ index, a, b }) => (
        <details className="border-t border-[var(--line)] pt-2" key={index}>
          <summary>Pregunta {index + 1}</summary>
          {[
            ['Antes', a],
            ['Después', b],
          ].map(([label, question]) => (
            <div className="mt-2" key={String(label)}>
              <strong>{String(label)}</strong>
              {typeof question === 'object' && question !== null ? (
                <p>
                  {question.texto} · {question.area} · {question.tipo} ·{' '}
                  {question.opciones.join(' / ')}
                </p>
              ) : (
                <p>Sin pregunta</p>
              )}
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}

function Preview({ content }: { content: Content }) {
  const [index, setIndex] = useState(0);
  const [choices, setChoices] = useState<Record<number, string>>({});
  const currentIndex = Math.min(index, Math.max(0, content.preguntas.length - 1));
  const question = content.preguntas[currentIndex];
  return (
    <div className="space-y-4">
      <Notice>Simulación administrativa. Las respuestas de esta vista previa se descartan.</Notice>
      <section className="panel space-y-4">
        <h2>{content.nombre}</h2>
        <p className="quiet whitespace-pre-wrap">{content.instrucciones || content.descripcion}</p>
        {question ? (
          <>
            <div className="actions justify-between">
              <span className="pill">
                Pregunta {currentIndex + 1} de {content.preguntas.length}
              </span>
              <span className="quiet">{Object.keys(choices).length} respondidas</span>
            </div>
            <div className="progress">
              <span
                style={{
                  width: `${(Object.keys(choices).length / content.preguntas.length) * 100}%`,
                }}
              />
            </div>
            <h3 className="text-lg font-semibold">{question.texto}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {question.opciones.map((value, i) => (
                <button
                  key={i}
                  className="option"
                  aria-pressed={choices[currentIndex] === value}
                  onClick={() => setChoices({ ...choices, [currentIndex]: value })}
                >
                  {value}
                </button>
              ))}
            </div>
            <div className="actions">
              <button
                className="button"
                disabled={currentIndex === 0}
                onClick={() => setIndex(currentIndex - 1)}
              >
                Anterior
              </button>
              <button
                className="button button-primary"
                disabled={currentIndex >= content.preguntas.length - 1}
                onClick={() => setIndex(currentIndex + 1)}
              >
                Siguiente
              </button>
            </div>
          </>
        ) : (
          <p className="quiet">El borrador no tiene preguntas.</p>
        )}
      </section>
    </div>
  );
}

export function EditorCuestionario() {
  const { id } = useParams();
  const { actualizarTest } = useTests();
  const [params, setParams] = useSearchParams();
  const selectedTab = params.get('tab');
  const tab = tabs.find((value) => value === selectedTab) ?? tabs[0];
  const endpoint = `/tests/${id}/edicion`;
  const [data, setData] = useState<Edition>();
  const [form, setForm] = useState<Content>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState(0);
  const [comparison, setComparison] = useState<{
    title: string;
    before: Content;
    after: Content;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<Edition>(endpoint, { signal: controller.signal })
      .then(({ data: next }) => {
        setData(next);
        setForm(next.draft?.contenido ?? next.current);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(errorText(error));
      });
    return () => controller.abort();
  }, [endpoint]);

  const refresh = (next: Edition) => {
    setData(next);
    setForm(next.draft?.contenido ?? next.current);
  };
  const dirty = data?.draft && JSON.stringify(form) !== JSON.stringify(data.draft.contenido);
  async function operate(action: 'open' | 'save' | 'publish') {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const result =
        action === 'open'
          ? await api.post<Edition>(endpoint + '/borrador')
          : action === 'save'
            ? await api.put<Edition>(endpoint + '/borrador', {
                revision: data?.draft?.revision,
                contenido: form,
              })
            : await api.post<Edition>(endpoint + '/publicar', { revision: data?.draft?.revision });
      refresh(result.data);
      if (action === 'publish') actualizarTest(result.data.test);
      setNotice(
        action === 'publish'
          ? `Versión ${result.data.test.versionPublicada} publicada.`
          : action === 'save'
            ? 'Borrador guardado.'
            : 'Borrador abierto.',
      );
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }

  async function compareVersion(number: number) {
    setBusy(true);
    setError('');
    try {
      const [{ data: version }, previous] = await Promise.all([
        api.get<{ contenido: Content }>(endpoint + `/versiones/${number}`),
        number > 0
          ? api.get<{ contenido: Content }>(endpoint + `/versiones/${number - 1}`)
          : Promise.resolve(null),
      ]);
      setComparison({
        title:
          number > 0 ? `Cambios de la versión ${number}` : 'Línea base frente a la versión vigente',
        before: version.contenido,
        after: data!.current,
      });
      if (previous)
        setComparison({
          title: `Cambios de la versión ${number}`,
          before: previous.data.contenido,
          after: version.contenido,
        });
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  const editing = !!data?.draft;
  const question = form?.preguntas[selected];
  const areas =
    data?.test.tipo === 'CHASIDE'
      ? ['C', 'H', 'A', 'S', 'I', 'D', 'E']
      : ['psicosomaticos', 'ansiedad', 'disfuncion_social', 'depresion'];
  const areaNames: Record<string, string> = {
    C: 'Administrativas y contables',
    H: 'Humanísticas y sociales',
    A: 'Artísticas',
    S: 'Medicina y salud',
    I: 'Ingenierías y computación',
    D: 'Defensa y seguridad',
    E: 'Ciencias exactas y agrarias',
    psicosomaticos: 'Síntomas psicosomáticos',
    ansiedad: 'Ansiedad',
    disfuncion_social: 'Disfunción social',
    depresion: 'Depresión',
  };

  function editQuestion(patch: Partial<Question>) {
    if (!form) return;
    setForm({
      ...form,
      preguntas: form.preguntas.map((item, index) =>
        index === selected ? { ...item, ...patch } : item,
      ),
    });
  }
  function move(offset: number) {
    if (!form) return;
    const list = [...form.preguntas];
    const next = selected + offset;
    if (next < 0 || next >= list.length) return;
    [list[selected], list[next]] = [list[next], list[selected]];
    setSelected(next);
    setForm({ ...form, preguntas: list });
  }

  return (
    <AdminLayout>
      <Link className="button mb-4" to="/cuestionarios">
        <Icon name="volver" size={16} /> Cuestionarios
      </Link>
      <PageTitle
        title={data?.test.nombre ?? 'Editor de cuestionarios'}
        description={
          data
            ? `${data.test.tipo === 'GHQ28' ? 'GHQ-28' : data.test.tipo} · ${data.test.versionPublicada ? 'Versión ' + data.test.versionPublicada : 'Versión inicial'} · ${data.test.tiempo} de referencia`
            : undefined
        }
        action={
          data && (
            <div className="actions">
              {!editing ? (
                <button
                  className="button button-primary"
                  disabled={busy}
                  onClick={() => void operate('open')}
                >
                  Crear borrador
                </button>
              ) : (
                <>
                  <button
                    className="button"
                    disabled={busy || !dirty}
                    type="submit"
                    form="form-edicion"
                  >
                    Guardar borrador
                  </button>
                  <button
                    className="button button-primary"
                    disabled={busy || !!dirty || !!data.issues.length}
                    onClick={() => {
                      setParams({ tab: 'Vista previa' });
                      setConfirm(true);
                    }}
                  >
                    Publicar cambios
                  </button>
                </>
              )}
            </div>
          )
        }
      />
      {error && <Notice kind="error">{error}</Notice>}
      {notice && <Notice kind="success">{notice}</Notice>}
      {!data && !error && <Notice>Cargando cuestionario…</Notice>}
      {data && form && (
        <>
          <div className="subnav" aria-label="Secciones del editor">
            {tabs.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={tab === name}
                onClick={() => setParams({ tab: name })}
              >
                {name}
              </button>
            ))}
          </div>
          {editing && !!data.issues.length && (
            <div className="mb-4">
              <Notice kind="error">
                <strong>Publicación bloqueada</strong>
                <ul className="list-disc pl-5">
                  {data.issues.slice(0, 5).map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              </Notice>
            </div>
          )}
          {dirty && (
            <div className="mb-4">
              <Notice>Tienes cambios sin guardar.</Notice>
            </div>
          )}
          {tab === 'Información general' && (
            <form
              id="form-edicion"
              className="panel grid gap-4 max-w-3xl"
              onSubmit={(e) => {
                e.preventDefault();
                void operate('save');
              }}
            >
              <h2>{editing ? 'Información del borrador' : 'Información vigente'}</h2>
              <label className="field">
                <span>Nombre</span>
                <input
                  className="input"
                  value={form.nombre}
                  required
                  maxLength={150}
                  readOnly={!editing}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Descripción</span>
                <textarea
                  className="input"
                  value={form.descripcion}
                  required
                  maxLength={2500}
                  readOnly={!editing}
                  onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Instrucciones para estudiantes</span>
                <textarea
                  className="input"
                  value={form.instrucciones}
                  maxLength={3000}
                  readOnly={!editing}
                  onChange={(e) => setForm({ ...form, instrucciones: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Disponibilidad</span>
                <select
                  className="input"
                  value={String(form.activo)}
                  disabled={!editing}
                  onChange={(e) => setForm({ ...form, activo: e.target.value === 'true' })}
                >
                  <option value="true">Activo</option>
                  <option value="false">Inactivo</option>
                </select>
              </label>
              <p className="quiet">
                La duración vigente es {data.test.tiempo}. Su modificación requiere revisión
                institucional.
              </p>
            </form>
          )}
          {tab === 'Preguntas' && (
            <form
              id="form-edicion"
              className="edit-grid"
              onSubmit={(e) => {
                e.preventDefault();
                void operate('save');
              }}
            >
              <section className="panel">
                <h2>Preguntas · {form.preguntas.length}</h2>
                <label className="field mt-3">
                  <span>Buscar por enunciado</span>
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="input"
                  />
                </label>
                <label className="field mt-3">
                  <span>Área o dimensión</span>
                  <select
                    className="input"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    <option value="">Todas</option>
                    {areas.map((area) => (
                      <option key={area} value={area}>
                        {areaNames[area]}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="question-index">
                  {form.preguntas.map(
                    (q, i) =>
                      q.texto.toLowerCase().includes(search.toLowerCase()) &&
                      (!category || q.area === category) && (
                        <button
                          type="button"
                          aria-pressed={selected === i}
                          key={i}
                          onClick={() => setSelected(i)}
                        >
                          <strong>{i + 1}.</strong> {q.texto}
                        </button>
                      ),
                  )}
                </div>
                {editing && (
                  <button
                    type="button"
                    className="button mt-3"
                    onClick={() => {
                      setSelected(form.preguntas.length);
                      setForm({
                        ...form,
                        preguntas: [
                          ...form.preguntas,
                          {
                            id: null,
                            texto: '',
                            area: areas[0],
                            tipo: data.test.tipo === 'CHASIDE' ? 'Interes' : 'GHQ28',
                            opciones:
                              data.test.tipo === 'CHASIDE' ? ['Sí', 'No'] : ['', '', '', ''],
                          },
                        ],
                      });
                    }}
                  >
                    Añadir pregunta
                  </button>
                )}
              </section>
              {question ? (
                <section className="panel grid gap-4">
                  <div className="actions justify-between">
                    <h2>Pregunta {selected + 1}</h2>
                    <span className="pill">{areaNames[question.area] ?? question.area}</span>
                  </div>
                  <label className="field">
                    <span>Enunciado</span>
                    <textarea
                      className="input"
                      required
                      maxLength={500}
                      readOnly={!editing}
                      value={question.texto}
                      onChange={(e) => editQuestion({ texto: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span>Área o dimensión</span>
                    <select
                      className="input"
                      disabled={!editing}
                      value={question.area}
                      onChange={(e) => editQuestion({ area: e.target.value })}
                    >
                      {areas.map((area) => (
                        <option key={area} value={area}>
                          {areaNames[area]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {data.test.tipo === 'CHASIDE' && (
                    <label className="field">
                      <span>Clasificación</span>
                      <select
                        className="input"
                        disabled={!editing}
                        value={question.tipo}
                        onChange={(e) => editQuestion({ tipo: e.target.value })}
                      >
                        <option value="Interes">Interés</option>
                        <option value="Aptitud">Aptitud</option>
                      </select>
                    </label>
                  )}
                  {question.opciones.map((value, index) => (
                    <label key={index} className="field">
                      <span>
                        Opción {index + 1}
                        {data.test.tipo === 'GHQ28'
                          ? ` · Puntuación vigente: ${index < 2 ? 0 : 1}`
                          : ''}
                      </span>
                      <input
                        className="input"
                        value={value}
                        required
                        maxLength={100}
                        readOnly={!editing}
                        onChange={(e) =>
                          editQuestion({
                            opciones: question.opciones.map((option, i) =>
                              i === index ? e.target.value : option,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                  {editing && (
                    <div className="actions">
                      <button
                        className="button"
                        type="button"
                        disabled={!selected}
                        onClick={() => move(-1)}
                      >
                        Subir
                      </button>
                      <button
                        className="button"
                        type="button"
                        disabled={selected >= form.preguntas.length - 1}
                        onClick={() => move(1)}
                      >
                        Bajar
                      </button>
                      <button
                        className="button"
                        type="button"
                        onClick={() => {
                          setForm({
                            ...form,
                            preguntas: form.preguntas.filter((_, i) => i !== selected),
                          });
                          setSelected(Math.max(0, selected - 1));
                        }}
                      >
                        Retirar del borrador
                      </button>
                    </div>
                  )}
                  <p className="quiet">
                    La publicación de cambios de estructura o contenido de las preguntas requiere
                    validación institucional.
                  </p>
                </section>
              ) : (
                <Empty title="Selecciona una pregunta" />
              )}
            </form>
          )}
          {tab === 'Vista previa' && (
            <>
              <Preview
                key={data.draft?.revision ?? data.test.versionPublicada ?? 'vigente'}
                content={form}
              />
              {editing && (
                <details className="panel mt-4">
                  <summary className="font-semibold">
                    Comparar el borrador con la versión vigente
                  </summary>
                  <div className="mt-3">
                    <Differences before={data.current} after={form} />
                  </div>
                </details>
              )}
            </>
          )}
          {tab === 'Versiones' && (
            <section className="panel space-y-4">
              <h2>Historial de publicaciones</h2>
              {!data.history.length ? (
                <p className="quiet">Aún no se han publicado cambios desde el editor.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Versión</th>
                        <th scope="col">Fecha</th>
                        <th scope="col">Responsable</th>
                        <th scope="col">Cambios</th>
                        <th scope="col">Detalle</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.history.map((h) => (
                        <tr key={h.numero}>
                          <td>
                            {h.numero || 'Línea base'}{' '}
                            {h.numero === data.test.versionPublicada && (
                              <span className="pill">Vigente</span>
                            )}
                          </td>
                          <td>
                            {h.publicadoEn
                              ? new Date(h.publicadoEn).toLocaleString('es-EC')
                              : 'Sin fecha de publicación'}
                          </td>
                          <td>{h.responsable ?? 'Registro original'}</td>
                          <td>{h.resumen}</td>
                          <td>
                            <button
                              className="button"
                              disabled={busy}
                              onClick={() => void compareVersion(h.numero)}
                            >
                              Ver diferencias
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {comparison && (
                <div className="border-t border-[var(--line)] pt-4">
                  <h2>{comparison.title}</h2>
                  <Differences before={comparison.before} after={comparison.after} />
                </div>
              )}
            </section>
          )}
          {(tab === 'Vista previa' || tab === 'Versiones') && editing && (
            <form
              id="form-edicion"
              onSubmit={(e) => {
                e.preventDefault();
                void operate('save');
              }}
            />
          )}
          {confirm && (
            <Confirm
              title="¿Publicar una nueva versión?"
              confirm="Confirmar publicación"
              busy={busy}
              onClose={() => setConfirm(false)}
              onConfirm={() => void operate('publish')}
            >
              <Differences before={data.current} after={form} />
              <p className="mt-3">
                Los intentos iniciados conservan su catálogo y sus puntuaciones.
              </p>
              {data.current.activo && !form.activo && (
                <p className="mt-2">
                  La desactivación impide iniciar o entregar evaluaciones mientras el cuestionario
                  esté inactivo.
                </p>
              )}
            </Confirm>
          )}
        </>
      )}
    </AdminLayout>
  );
}
