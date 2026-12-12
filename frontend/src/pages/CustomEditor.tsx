import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AdminLayout } from '../components/AdminLayout';
import { PageTitle, Notice } from '../components/Interface';
import { useTests } from '../context/TestContext';
import api from '../services/api';
import type { Test } from '../types';
import { QuestionInput } from '../evaluations/QuestionInput';
import { kinds, message, move } from '../evaluations/model';
import type { Answers, Draft, Kind, Question } from '../evaluations/model';

interface Edition {
  test: Test;
  draft?: { revision: string; contenido: Draft; actualizadoEn: string };
  versions: Array<{ numero: number; publicadoEn: string }>;
}
const blank: Draft = {
  name: '',
  description: '',
  instructions: '',
  category: '',
  durationMinutes: null,
  scored: false,
  questions: [],
};
const option = (label = '') => ({ id: crypto.randomUUID(), label, points: 0 });
const newQuestion = (kind: Kind): Question => ({
  id: crypto.randomUUID(),
  text: '',
  help: '',
  kind,
  required: true,
  options:
    kind === 'abierta'
      ? []
      : kind === 'binaria'
        ? [option('Sí'), option('No')]
        : kind === 'likert'
          ? [1, 2, 3, 4, 5].map((value) => ({ ...option(String(value)), value }))
          : [option(), option()],
  maxSelection: null,
  maxLength: kind === 'abierta' ? 250 : null,
});

export function CustomEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { recargarTests } = useTests();
  const [edition, setEdition] = useState<Edition>();
  const [draft, setDraft] = useState<Draft>(blank);
  const [preview, setPreview] = useState<Draft>();
  const [previewAnswers, setPreviewAnswers] = useState<Answers>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [ready, setReady] = useState(!id);
  const base = '/tests/personalizados';

  function load(data: Edition) {
    setEdition(data);
    if (data.draft) setDraft(data.draft.contenido);
    setReady(true);
  }
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    void api
      .get<Edition>(base + '/' + id, { signal: controller.signal })
      .then(({ data }) => load(data))
      .catch((err: unknown) => {
        if (!controller.signal.aborted)
          setError(message(err, 'No se pudo cargar el cuestionario.'));
      });
    return () => controller.abort();
  }, [id]);
  const edit = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));
  function editQuestion(index: number, change: Partial<Question>) {
    setDraft((current) => ({
      ...current,
      questions: current.questions.map((question, i) =>
        i === index ? { ...question, ...change } : question,
      ),
    }));
  }
  async function act(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    setStatus('');
    try {
      await work();
    } catch (err) {
      setError(message(err, 'No se pudo completar la operación.'));
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    const payload = { contenido: draft };
    const { data } = id
      ? await api.put<Edition>(base + '/' + id + '/borrador', {
          ...payload,
          revision: edition?.draft?.revision,
        })
      : await api.post<Edition>(base, payload);
    load(data);
    recargarTests();
    setStatus('Borrador guardado.');
    if (!id) void navigate('/cuestionarios/personalizados/' + data.test.id, { replace: true });
    return data;
  }
  function show(content: Draft) {
    setPreviewAnswers({});
    setPreview(content);
  }
  const editable = ready && (!id || edition?.draft);
  return (
    <AdminLayout>
      <PageTitle title={id ? 'Editor de cuestionario personalizado' : 'Nuevo cuestionario'} />
      <Link className="button mb-4" to="/cuestionarios">
        Volver a Cuestionarios
      </Link>
      {error && <Notice kind="error">{error}</Notice>}
      {status && (
        <p role="status" className="quiet mb-4">
          {status}
        </p>
      )}
      {edition && (
        <section className="panel mb-4">
          <h2>{edition.test.nombre}</h2>
          <div className="actions mt-2">
            <span className="pill">
              {edition.test.versionPublicada
                ? 'Publicado · v' + edition.test.versionPublicada
                : 'Borrador'}
            </span>
            <span className="pill neutral">{edition.test.activo ? 'Activo' : 'Inactivo'}</span>
          </div>
          {edition.test.fechaCreacion && (
            <p className="quiet">
              Creado: {new Date(edition.test.fechaCreacion).toLocaleString('es-EC')}
            </p>
          )}
          {edition.draft && (
            <p className="quiet">
              Actualizado: {new Date(edition.draft.actualizadoEn).toLocaleString('es-EC')}
            </p>
          )}
          <div className="actions mt-3">
            {!edition.draft && (
              <button
                className="button"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    load((await api.post<Edition>(base + '/' + id + '/borrador')).data);
                  })
                }
              >
                Abrir borrador
              </button>
            )}
            {!!edition.test.versionPublicada && (
              <button
                className="button"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    load(
                      (
                        await api.patch<Edition>(base + '/' + id + '/disponibilidad', {
                          activo: !edition.test.activo,
                        })
                      ).data,
                    );
                    recargarTests();
                  })
                }
              >
                {edition.test.activo ? 'Desactivar' : 'Activar'}
              </button>
            )}
          </div>
          {!!edition.versions.length && (
            <div className="actions mt-3" aria-label="Versiones publicadas">
              {edition.versions.map(({ numero }) => (
                <button
                  className="button"
                  key={numero}
                  disabled={busy}
                  onClick={() =>
                    void act(async () =>
                      show(
                        (
                          await api.get<{ contenido: Draft }>(
                            base + '/' + id + '/versiones/' + numero,
                          )
                        ).data.contenido,
                      ),
                    )
                  }
                >
                  Ver versión {numero}
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      {editable && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void act(async () => {
              await save();
            });
          }}
          className="space-y-4"
        >
          <section className="panel grid gap-4 sm:grid-cols-2">
            <label className="field">
              Nombre
              <input
                className="input"
                required
                maxLength={150}
                value={draft.name}
                onChange={(e) => edit({ name: e.target.value })}
              />
            </label>
            <label className="field">
              Categoría (opcional)
              <input
                className="input"
                maxLength={80}
                value={draft.category}
                onChange={(e) => edit({ category: e.target.value })}
              />
            </label>
            <label className="field">
              Descripción
              <textarea
                className="input"
                maxLength={1000}
                value={draft.description}
                onChange={(e) => edit({ description: e.target.value })}
              />
            </label>
            <label className="field">
              Instrucciones
              <textarea
                className="input"
                maxLength={1500}
                value={draft.instructions}
                onChange={(e) => edit({ instructions: e.target.value })}
              />
            </label>
            <label className="field">
              Duración en minutos (vacío: sin límite)
              <input
                className="input"
                type="number"
                min={1}
                max={720}
                value={draft.durationMinutes ?? ''}
                onChange={(e) =>
                  edit({ durationMinutes: e.target.value ? Number(e.target.value) : null })
                }
              />
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.scored}
                onChange={(e) => edit({ scored: e.target.checked })}
              />{' '}
              Calcular puntuación
            </label>
          </section>
          <section className="space-y-3">
            <h2>Preguntas ({draft.questions.length})</h2>
            <button
              type="button"
              className="button"
              disabled={draft.questions.length >= 60}
              onClick={() => edit({ questions: [...draft.questions, newQuestion('unica')] })}
            >
              Agregar pregunta
            </button>
            {draft.questions.map((q, i) => (
              <article className="panel grid gap-3" key={q.id} aria-label={'Pregunta ' + (i + 1)}>
                <div className="actions">
                  <strong>Pregunta {i + 1}</strong>
                  <button
                    type="button"
                    className="button"
                    disabled={!i}
                    onClick={() => edit({ questions: move(draft.questions, i, -1) })}
                  >
                    Subir pregunta
                  </button>
                  <button
                    type="button"
                    className="button"
                    disabled={i === draft.questions.length - 1}
                    onClick={() => edit({ questions: move(draft.questions, i, 1) })}
                  >
                    Bajar pregunta
                  </button>
                  <button
                    type="button"
                    className="button"
                    disabled={draft.questions.length >= 60}
                    onClick={() =>
                      edit({
                        questions: [
                          ...draft.questions.slice(0, i + 1),
                          {
                            ...q,
                            id: crypto.randomUUID(),
                            options: q.options.map((o) => ({ ...o, id: crypto.randomUUID() })),
                          },
                          ...draft.questions.slice(i + 1),
                        ],
                      })
                    }
                  >
                    Duplicar
                  </button>
                  <button
                    type="button"
                    className="button"
                    onClick={() =>
                      edit({ questions: draft.questions.filter((_, index) => index !== i) })
                    }
                  >
                    Eliminar pregunta
                  </button>
                </div>
                <label className="field">
                  Tipo
                  <select
                    className="input"
                    value={q.kind}
                    onChange={(e) =>
                      editQuestion(i, {
                        ...newQuestion(e.target.value as Kind),
                        id: q.id,
                        text: q.text,
                        help: q.help,
                        required: q.required,
                      })
                    }
                  >
                    {Object.entries(kinds).map(([value, name]) => (
                      <option key={value} value={value}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Enunciado
                  <input
                    className="input"
                    maxLength={300}
                    value={q.text}
                    onChange={(e) => editQuestion(i, { text: e.target.value })}
                  />
                </label>
                <label className="field">
                  Ayuda (opcional)
                  <input
                    className="input"
                    maxLength={160}
                    value={q.help}
                    onChange={(e) => editQuestion(i, { help: e.target.value })}
                  />
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={q.required}
                    onChange={(e) => editQuestion(i, { required: e.target.checked })}
                  />{' '}
                  Obligatoria
                </label>
                {q.kind === 'multiple' && (
                  <label className="field">
                    Máximo de selecciones (opcional)
                    <input
                      className="input"
                      type="number"
                      min={1}
                      max={q.options.length}
                      value={q.maxSelection ?? ''}
                      onChange={(e) =>
                        editQuestion(i, {
                          maxSelection: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                    />
                  </label>
                )}
                {q.kind === 'abierta' && (
                  <label className="field">
                    Longitud máxima
                    <input
                      className="input"
                      type="number"
                      min={1}
                      max={500}
                      value={q.maxLength ?? 250}
                      onChange={(e) => editQuestion(i, { maxLength: Number(e.target.value) })}
                    />
                  </label>
                )}
                {q.options.map((o, j) => (
                  <div
                    key={o.id}
                    className="grid gap-2 rounded-md border border-slate-200 p-3 sm:grid-cols-2"
                  >
                    <label className="field">
                      Opción {j + 1}
                      <input
                        className="input"
                        maxLength={60}
                        readOnly={q.kind === 'binaria'}
                        value={o.label}
                        onChange={(e) =>
                          editQuestion(i, {
                            options: q.options.map((item, index) =>
                              index === j ? { ...item, label: e.target.value } : item,
                            ),
                          })
                        }
                      />
                    </label>
                    {q.kind === 'likert' && (
                      <label className="field">
                        Valor ordinal
                        <input
                          className="input"
                          type="number"
                          min={-100}
                          max={100}
                          value={o.value ?? 0}
                          onChange={(e) =>
                            editQuestion(i, {
                              options: q.options.map((item, index) =>
                                index === j ? { ...item, value: Number(e.target.value) } : item,
                              ),
                            })
                          }
                        />
                      </label>
                    )}
                    {draft.scored && (
                      <label className="field">
                        Puntos
                        <input
                          className="input"
                          type="number"
                          min={0}
                          max={1000}
                          value={o.points ?? 0}
                          onChange={(e) =>
                            editQuestion(i, {
                              options: q.options.map((item, index) =>
                                index === j ? { ...item, points: Number(e.target.value) } : item,
                              ),
                            })
                          }
                        />
                      </label>
                    )}
                    {q.kind !== 'binaria' && (
                      <div className="actions">
                        <button
                          className="button"
                          type="button"
                          disabled={!j}
                          onClick={() => editQuestion(i, { options: move(q.options, j, -1) })}
                        >
                          Subir opción
                        </button>
                        <button
                          className="button"
                          type="button"
                          disabled={j === q.options.length - 1}
                          onClick={() => editQuestion(i, { options: move(q.options, j, 1) })}
                        >
                          Bajar opción
                        </button>
                        <button
                          className="button"
                          type="button"
                          onClick={() =>
                            editQuestion(i, {
                              options: q.options.filter((_, index) => index !== j),
                              maxSelection: null,
                            })
                          }
                        >
                          Eliminar opción
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {q.kind !== 'abierta' && q.kind !== 'binaria' && (
                  <button
                    className="button"
                    type="button"
                    disabled={q.options.length >= 10}
                    onClick={() =>
                      editQuestion(i, {
                        options: [
                          ...q.options,
                          q.kind === 'likert'
                            ? { ...option(), value: (q.options.at(-1)?.value ?? 0) + 1 }
                            : option(),
                        ],
                      })
                    }
                  >
                    Agregar opción
                  </button>
                )}
              </article>
            ))}
          </section>
          <div className="actions">
            <button className="button button-primary" disabled={busy}>
              Guardar borrador
            </button>
            <button type="button" className="button" disabled={busy} onClick={() => show(draft)}>
              Vista previa
            </button>
            {id && (
              <button
                type="button"
                className="button"
                disabled={busy}
                onClick={() => {
                  if (!window.confirm('¿Guardar el borrador y publicar una nueva versión?')) return;
                  void act(async () => {
                    const saved = await save();
                    load(
                      (
                        await api.post<Edition>(base + '/' + id + '/publicar', {
                          revision: saved.draft?.revision,
                        })
                      ).data,
                    );
                    recargarTests();
                    setStatus('Versión publicada.');
                  });
                }}
              >
                Publicar
              </button>
            )}
          </div>
        </form>
      )}
      {preview && (
        <section className="panel mt-5 grid gap-4" aria-label="Vista previa">
          <div className="actions">
            <h2>Vista previa</h2>
            <button className="button" onClick={() => setPreview(undefined)}>
              Cerrar vista previa
            </button>
          </div>
          <h3>{preview.name}</h3>
          <p className="whitespace-pre-wrap">{preview.instructions}</p>
          {preview.questions.map((question) => (
            <QuestionInput
              key={question.id}
              question={question}
              value={previewAnswers[question.id]}
              onChange={(value) =>
                setPreviewAnswers((prev) => {
                  const next = { ...prev };
                  if (value === null) delete next[question.id];
                  else next[question.id] = value;
                  return next;
                })
              }
            />
          ))}
        </section>
      )}
    </AdminLayout>
  );
}
