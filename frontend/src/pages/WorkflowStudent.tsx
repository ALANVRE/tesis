import { useEffect, useState } from 'react';
import type { MouseEvent } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom';
import { StudentLayout } from '../components/StudentLayout';
import { Empty, Notice, PageTitle } from '../components/Interface';
import api from '../services/api';
import { useTests } from '../context/TestContext';
import type { Pregunta, Test } from '../types';
import { QuestionInput } from '../evaluations/QuestionInput';
import { message, stateLabels } from '../evaluations/model';
import type { Answers, Answer, Question, State } from '../evaluations/model';
import { useProgress } from '../evaluations/useProgress';

interface Assignment extends Test {
  estado: State;
  intentoId: string | null;
  respondidas: number;
  total: number;
  porcentaje: number;
  iniciadoEn: string | null;
  finalizadoEn: string | null;
  actualizadoEn: string | null;
}
interface Attempt {
  id: string;
  testId: number;
  nombre: string;
  instrumento: string;
  estado: State;
  revision: number;
  iniciadoEn: string;
  venceEn: string | null;
  duracionMinutos: number | null;
  actualizadoEn: string | null;
  ultimaPregunta: string | null;
  instrucciones: string;
  preguntas: Question[] | Pregunta[];
  respuestas: Answers;
}
const localDate = (date: string) => new Date(date).toLocaleString('es-EC');

export function WorkflowStudent() {
  const [records, setRecords] = useState<Assignment[]>();
  const [error, setError] = useState('');
  const [starting, setStarting] = useState<number>();
  const navigate = useNavigate();
  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<Assignment[]>('/evaluaciones/disponibles', { signal: controller.signal })
      .then(({ data }) => setRecords(data))
      .catch((err: unknown) => {
        if (!controller.signal.aborted)
          setError(message(err, 'No se pudieron cargar las evaluaciones.'));
      });
    return () => controller.abort();
  }, []);
  return (
    <StudentLayout>
      <PageTitle title="Mis evaluaciones" />
      {error && <Notice kind="error">{error}</Notice>}
      {!error && !records && <p role="status">Cargando evaluaciones…</p>}
      {records?.length === 0 && <Empty title="Sin evaluaciones asignadas" />}
      <div className="record-grid">
        {records?.map((row) => (
          <article key={row.id} className="panel">
            <span className="pill">{stateLabels[row.estado]}</span>
            <h2 className="mt-3">{row.nombre}</h2>
            <p className="quiet break-words">{row.descripcion}</p>
            {row.instrucciones && (
              <p className="quiet whitespace-pre-wrap break-words">{row.instrucciones}</p>
            )}
            <p>
              {row.tiempo} · {row.respondidas} de {row.total} preguntas respondidas
            </p>
            <progress
              className="w-full"
              max={100}
              value={row.porcentaje}
              aria-label={'Avance de ' + row.nombre}
            />
            <p>{row.porcentaje}% de avance</p>
            {row.iniciadoEn && <p>Inicio: {localDate(row.iniciadoEn)}</p>}
            {row.actualizadoEn && <p>Último guardado: {localDate(row.actualizadoEn)}</p>}
            {row.finalizadoEn && <p>Entrega confirmada: {localDate(row.finalizadoEn)}</p>}
            {row.estado === 'agotado' && <p>Solicita al administrador un nuevo intento.</p>}
            {row.estado === 'conflicto' && (
              <p>El administrador debe revisar el historial antes de continuar.</p>
            )}
            {row.estado === 'en_progreso' && row.intentoId && (
              <Link className="button button-primary mt-3" to={'/evaluar/' + row.intentoId}>
                Continuar cuestionario
              </Link>
            )}
            {row.estado === 'pendiente' && (
              <button
                className="button button-primary mt-3"
                disabled={starting !== undefined}
                onClick={() => {
                  if (
                    !window.confirm(
                      '¿Iniciar esta evaluación? Si tiene una duración obligatoria, el plazo comienza ahora.',
                    )
                  )
                    return;
                  setStarting(row.id);
                  setError('');
                  void api
                    .post<{ id: string }>('/evaluaciones/intentos', { testId: row.id })
                    .then(({ data }) => navigate('/evaluar/' + data.id))
                    .catch((err: unknown) =>
                      setError(message(err, 'No se pudo iniciar la evaluación.')),
                    )
                    .finally(() => setStarting(undefined));
                }}
              >
                Iniciar cuestionario
              </button>
            )}
          </article>
        ))}
      </div>
    </StudentLayout>
  );
}

export function WorkflowAttempt() {
  const { id } = useParams();
  const [attempt, setAttempt] = useState<Attempt>();
  const [error, setError] = useState('');
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<Attempt>(`/evaluaciones/intentos/${id}/progreso`, { signal: controller.signal })
      .then(({ data }) => {
        setError('');
        setAttempt(data);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted)
          setError(message(err, 'No se pudo recuperar la evaluación.'));
      });
    return () => controller.abort();
  }, [id, generation]);
  if (!error && attempt?.estado === 'en_progreso') {
    return (
      <AttemptForm
        key={id + ':' + generation}
        attempt={attempt}
        reload={() => {
          setAttempt(undefined);
          setGeneration(generation + 1);
        }}
      />
    );
  }
  return (
    <StudentLayout>
      {error && (
        <Notice kind="error">
          {error} <Link to="/test">Volver a Mis evaluaciones</Link>
        </Notice>
      )}
      {!error && !attempt && <p role="status">Recuperando evaluación…</p>}
      {!error && attempt?.estado === 'finalizado' && (
        <Notice>
          Entrega confirmada. <Link to="/test">Volver a Mis evaluaciones</Link>
        </Notice>
      )}
    </StudentLayout>
  );
}

function attemptQuestions(attempt: Attempt): Question[] {
  if (attempt.instrumento === 'PERSONALIZADO') return attempt.preguntas as Question[];
  return (attempt.preguntas as Pregunta[]).map((q) => ({
    id: String(q.id),
    text: q.texto,
    help: '',
    kind: 'unica',
    required: true,
    options: q.opciones.map((text) => ({ id: text, label: text })),
    maxSelection: null,
    maxLength: null,
  }));
}

const saveLabels = {
  idle: 'Sin cambios pendientes',
  pending: 'Cambios pendientes',
  saving: 'Guardando…',
  saved: 'Guardado correctamente',
  offline: 'Sin conexión · cambios pendientes',
  error: 'Error al guardar',
  conflict: 'Conflicto de actualización',
};

function AttemptForm({ attempt, reload }: { attempt: Attempt; reload: () => void }) {
  const questions = attemptQuestions(attempt);
  const [answers, setAnswers] = useState(attempt.respuestas);
  const [index, setIndex] = useState(
    Math.max(
      0,
      questions.findIndex((q) => q.id === attempt.ultimaPregunta),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now);
  const navigate = useNavigate();
  const { getTestById } = useTests();
  const question = questions[index];
  const progress = useProgress(attempt.id, attempt.revision, attempt.actualizadoEn, question.id);
  const legacyTime =
    attempt.instrumento === 'PERSONALIZADO'
      ? null
      : Number.parseInt(getTestById(attempt.testId)?.tiempo ?? '', 10) ||
        (attempt.instrumento === 'GHQ28' ? 15 : 30);
  const deadline = attempt.venceEn
    ? Date.parse(attempt.venceEn)
    : legacyTime
      ? Date.parse(attempt.iniciadoEn) + legacyTime * 60000
      : null;
  const remaining = deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
  const expired = Boolean(attempt.venceEn && remaining === 0);
  const answered = Object.keys(answers).length;
  const missing = questions.filter((q) => q.required && !answers[q.id]).length;
  const optional = questions.filter((q) => !q.required && !answers[q.id]).length;
  useEffect(() => {
    if (deadline === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [deadline]);

  function change(value: Answer | null) {
    setAnswers((prev) => {
      const next = { ...prev };
      if (value === null) delete next[question.id];
      else next[question.id] = value;
      return next;
    });
    progress.queue(question.id, [question.id, value]);
  }

  function go(index: number) {
    setIndex(index);
    progress.queue(questions[index].id);
  }

  async function saveAndLeave() {
    setBusy(true);
    setError('');
    try {
      await progress.flush();
      void navigate('/test');
    } catch (err) {
      setError(
        message(
          err,
          'No se confirmó el guardado. Puedes reintentar o salir con cambios pendientes.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    if (
      missing ||
      !window.confirm(
        `¿Confirmar entrega definitiva? ${answered} de ${questions.length} respondidas.${optional ? ' Opcionales sin responder: ' + optional + '.' : ''}`,
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      const revision = await progress.flush();
      await api.post(`/evaluaciones/intentos/${attempt.id}/finalizar`, { revision });
      void navigate('/test');
    } catch (err) {
      setError(message(err, 'No se confirmó la entrega. Reintenta sin cambiar las respuestas.'));
    } finally {
      setBusy(false);
    }
  }

  const canLeave = () =>
    !progress.dirty ||
    window.confirm('Hay cambios no confirmados. ¿Salir y perder los cambios pendientes?');
  const history = useBlocker(({ historyAction }) => progress.dirty && historyAction === 'POP');
  useEffect(() => {
    if (history.state !== 'blocked') return;
    if (window.confirm('Hay cambios no confirmados. ¿Salir y perder los cambios pendientes?')) {
      history.proceed();
    } else {
      history.reset();
    }
  }, [history]);

  function leave(event: MouseEvent<HTMLAnchorElement>) {
    if (!canLeave()) event.preventDefault();
  }

  return (
    <StudentLayout canLeave={canLeave}>
      <PageTitle title={attempt.nombre} />
      {attempt.instrucciones && <p className="whitespace-pre-wrap mb-4">{attempt.instrucciones}</p>}
      <p>
        {answered} de {questions.length} preguntas respondidas
      </p>
      <progress
        className="w-full mb-4"
        max={questions.length}
        value={answered}
        aria-label="Preguntas respondidas"
      />
      {remaining !== null && (
        <p className="quiet">
          {legacyTime ? 'Tiempo orientativo' : 'Tiempo restante'}: {Math.floor(remaining / 60)}:
          {String(remaining % 60).padStart(2, '0')}
        </p>
      )}
      {expired && (
        <Notice kind="error">
          Tiempo agotado. El progreso confirmado se conserva. Solicita un nuevo intento al
          administrador.
        </Notice>
      )}
      <section className="panel mt-4">
        <p className="quiet mb-3">
          Pregunta {index + 1} de {questions.length}
        </p>
        <QuestionInput
          question={question}
          value={answers[question.id]}
          onChange={change}
          disabled={busy || expired}
        />
        <div className="actions mt-4">
          <button
            className="button"
            disabled={busy || expired || index === 0}
            onClick={() => go(index - 1)}
          >
            Anterior
          </button>
          <button
            className="button"
            disabled={busy || expired || index === questions.length - 1}
            onClick={() => go(index + 1)}
          >
            Siguiente
          </button>
        </div>
      </section>
      <p role="status" className="mt-4">
        {saveLabels[progress.status]}
        {progress.lastSaved ? ' · Último guardado: ' + localDate(progress.lastSaved) : ''}
      </p>
      {progress.dirty && (
        <p className="quiet">Los cambios sin confirmar pueden perderse al cerrar el navegador.</p>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      <div className="actions mt-4">
        <button
          className="button"
          disabled={busy || expired || progress.status === 'conflict'}
          onClick={() => void saveAndLeave()}
        >
          Guardar y salir
        </button>
        <button
          className="button"
          disabled={busy || expired || progress.status === 'conflict'}
          onClick={() => {
            setError('');
            void progress
              .flush()
              .catch((err: unknown) =>
                setError(message(err, 'No se pudo guardar. Revisa el estado de la conexión.')),
              );
          }}
        >
          Guardar ahora
        </button>
        <button
          className="button button-primary"
          disabled={busy || expired || missing > 0 || progress.status === 'conflict'}
          onClick={() => void finish()}
        >
          Finalizar cuestionario
        </button>
        {progress.status === 'conflict' && (
          <button
            className="button"
            onClick={() => {
              if (
                window.confirm('¿Descartar los cambios locales y recuperar el avance confirmado?')
              )
                reload();
            }}
          >
            Recuperar avance del servidor
          </button>
        )}
        <Link to="/test" className="button" onClick={leave}>
          {progress.dirty ? 'Salir sin guardar cambios pendientes' : 'Volver'}
        </Link>
      </div>
      {missing > 0 && <p className="quiet mt-2">Faltan {missing} preguntas obligatorias.</p>}
    </StudentLayout>
  );
}
