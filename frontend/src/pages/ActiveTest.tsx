import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { useNavigate, useParams } from 'react-router-dom';
import { useTests } from '../context/TestContext';
import { useToast } from '../components/Toast';
import { CountdownTimer } from '../components/CountdownTimer';
import api, { permissionError } from '../services/api';
import type { Pregunta } from '../types';

const ActiveEvaluation = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { getTestById, iniciarEvaluacion, finalizarEvaluacion, loading: cargandoEvaluaciones } = useTests();
  const { addToast } = useToast();

  const test = getTestById(Number(id));
  const esGHQ28 = test?.tipo === 'GHQ28';

  const [preguntas, setPreguntas] = useState<Pregunta[]>([]);
  const [cargandoPreguntas, setCargandoPreguntas] = useState(true);
  const [preguntaActual, setPreguntaActual] = useState(0);
  const [respuestas, setRespuestas] = useState<Record<number, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [tiempoAgotado, setTiempoAgotado] = useState(false);
  const [deadline, setDeadline] = useState<number>();
  const [versionCatalogo, setVersionCatalogo] = useState('');
  const [attemptId, setAttemptId] = useState<string>();
  const [isStarting, setIsStarting] = useState(false);
  const startPending = useRef(false);
  const [catalogoObsoleto, setCatalogoObsoleto] = useState(false);
  const submissionPending = useRef(false);
  const [mostrarInstrucciones, setMostrarInstrucciones] = useState(true);
  const [errorPreguntas, setErrorPreguntas] = useState('');
  const mainRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    void api.get<Pregunta[]>(`/tests/${id}/preguntas`, { signal: controller.signal })
      .then(res => {
        const version = res.headers['x-catalog-version'];
        if (typeof version !== 'string' || !/^[a-f0-9]{64}$/.test(version) ||
            !Array.isArray(res.data) || res.data.length === 0) {
          throw new Error('Catálogo no disponible');
        }
        setVersionCatalogo(version);
        setPreguntas(res.data);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setErrorPreguntas(permissionError(error, 'No se pudo cargar esta evaluación. Comprueba tu conexión o consulta con el administrador.'));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setCargandoPreguntas(false);
      });
    return () => controller.abort();
  }, [id]);

  const preguntasRespondidas = preguntas.filter(({ id, opciones }) => opciones.includes(respuestas[id])).length;
  const todasRespondidas = preguntas.length > 0 && preguntasRespondidas === preguntas.length;
  const progreso = preguntas.length > 0 ? (preguntasRespondidas / preguntas.length) * 100 : 0;
  const pregunta = preguntas[preguntaActual];

  const handleSeleccionarOpcion = (opcion: string) => {
    if (!pregunta) return;
    setRespuestas((prev) => ({ ...prev, [pregunta.id]: opcion }));
  };

  const siguientePregunta = () => {
    if (preguntaActual < preguntas.length - 1) {
      setPreguntaActual(preguntaActual + 1);
      mainRef.current?.scrollTo(0, 0);
    }
  };

  const anteriorPregunta = () => {
    if (preguntaActual > 0) {
      setPreguntaActual(preguntaActual - 1);
      mainRef.current?.scrollTo(0, 0);
    }
  };

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (mostrarInstrucciones || showReview || showConfirm || tiempoAgotado) return;
    const p = preguntas[preguntaActual];
    if (!p) return;

    const numOps = p.opciones.length;
    for (let i = 0; i < numOps; i++) {
      if (e.key === String(i + 1) && p.opciones[i]) {
        setRespuestas((prev) => ({ ...prev, [p.id]: p.opciones[i] }));
        return;
      }
    }

    if (e.key === 'ArrowRight' && respuestas[p.id]) {
      if (preguntaActual < preguntas.length - 1) {
        setPreguntaActual(preguntaActual + 1);
      }
    } else if (e.key === 'ArrowLeft') {
      if (preguntaActual > 0) {
        setPreguntaActual(preguntaActual - 1);
      }
    }
  }, [mostrarInstrucciones, preguntaActual, showReview, showConfirm, respuestas, preguntas, tiempoAgotado]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const handleFinalizarClick = () => {
    if (!todasRespondidas) {
      addToast(`Faltan ${preguntas.length - preguntasRespondidas} preguntas por responder`, 'warning');
      return;
    }
    setShowReview(true);
  };

  const handleConfirmSubmit = async () => {
    if (submissionPending.current || !todasRespondidas || !attemptId || catalogoObsoleto) return;
    submissionPending.current = true;
    setIsSubmitting(true);
    try {
      await finalizarEvaluacion(attemptId, respuestas);
      addToast('¡Test completado! Tus respuestas han sido enviadas.', 'success');
      navigate('/test');
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        setCatalogoObsoleto(true);
        addToast('El envío entra en conflicto con el intento registrado. Vuelve a la lista de evaluaciones.', 'error');
      } else {
        addToast(permissionError(error, 'No se confirmó el guardado. Puedes reintentar el envío.'), 'error');
      }
    } finally {
      submissionPending.current = false;
      setIsSubmitting(false);
      setShowConfirm(false);
    }
  };

  const handleTimeout = () => {
    setTiempoAgotado(true);
    if (todasRespondidas) void handleConfirmSubmit();
  };

  const irAPregunta = (index: number) => {
    setPreguntaActual(index);
  };

  const parseTiempo = (tiempo: string): number => {
    const match = tiempo.match(/(\d+)/);
    const duration = match ? Number(match[1]) : 0;
    return Number.isSafeInteger(duration) && duration > 0 ? duration : esGHQ28 ? 15 : 30;
  };

  const minutes = parseTiempo(test?.tiempo || (esGHQ28 ? '15 min' : '30 min'));
  const beginEvaluation = async () => {
    if (startPending.current || catalogoObsoleto || !id || !versionCatalogo) return;
    startPending.current = true;
    setIsStarting(true);
    try {
      const startedId = await iniciarEvaluacion(Number(id), versionCatalogo);
      setAttemptId(startedId);
      setDeadline(Date.now() + minutes * 60_000);
      setMostrarInstrucciones(false);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        setCatalogoObsoleto(true);
        addToast('Las preguntas cambiaron. Vuelve a cargar la evaluación.', 'error');
      } else {
        addToast(permissionError(error, 'No se pudo iniciar el intento. Intenta nuevamente.'), 'error');
      }
    } finally {
      startPending.current = false;
      setIsStarting(false);
    }
  };

  if (tiempoAgotado) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-blue-50">
        <div className="text-center p-8">
          <div className="w-20 h-20 mx-auto bg-yellow-100 rounded-full flex items-center justify-center mb-6">
            <svg className="w-10 h-10 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2">Tiempo agotado</h1>
          <p className="text-gray-500" role="status">
            {isSubmitting ? 'Enviando respuestas…' : catalogoObsoleto
              ? 'El envío entra en conflicto con el intento registrado.'
              : todasRespondidas ? 'No se confirmó el guardado. Puedes reintentar el envío.'
              : 'La evaluación quedó incompleta y no se guardó.'}
          </p>
          {!isSubmitting && (
            <div className="mt-4 flex justify-center gap-4">
              <button onClick={() => navigate('/test')} className="underline">Volver</button>
              {todasRespondidas && !catalogoObsoleto && (
                <button onClick={handleConfirmSubmit} className="font-semibold underline">Reintentar envío</button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (errorPreguntas) {
    return <p role="alert">{errorPreguntas} <a href="/test">Volver</a></p>;
  }

  if (cargandoPreguntas || cargandoEvaluaciones) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-blue-50">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin h-10 w-10 border-4 border-blue-600 border-t-transparent rounded-full" role="status">
            <span className="sr-only">Cargando preguntas...</span>
          </div>
          <p className="text-gray-500 text-sm">Cargando preguntas desde el servidor...</p>
        </div>
      </div>
    );
  }

  if (!test) {
    return <p role="alert">No se pudo cargar la información de la evaluación. <a href="/test">Volver</a></p>;
  }

  if (showReview) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50">
        <header className="bg-white shadow-sm p-4 border-b border-gray-200 sticky top-0 z-20">
          <div className="max-w-3xl mx-auto flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-gray-800">Revisa tus respuestas</h1>
              <p className="text-sm text-gray-500">
                <span className="font-semibold text-green-600">{preguntasRespondidas}</span> de {preguntas.length} preguntas respondidas
              </p>
            </div>
            <CountdownTimer
              minutes={minutes}
              deadline={deadline}
              onTimeout={handleTimeout}
            />
          </div>
        </header>
        <main className="max-w-3xl mx-auto p-4 space-y-3 pb-24">
          {preguntas.map((p, i) => (
            <div
              key={p.id}
              className={`bg-white rounded-xl border-2 p-4 transition-all hover:shadow-md ${
                respuestas[p.id] ? 'border-green-200' : 'border-red-200'
              }`}
            >
              <div className="flex items-start gap-3">
                <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                  respuestas[p.id]
                    ? 'bg-green-100 text-green-700'
                    : 'bg-red-100 text-red-600'
                }`}>
                  {i + 1}
                </span>
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-800">{p.texto}</p>
                  <p className={`text-sm mt-1 font-semibold flex items-center gap-1.5 ${
                    respuestas[p.id] ? 'text-green-700' : 'text-red-500'
                  }`}>
                    {respuestas[p.id] ? (
                      <>
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                        </svg>
                        {respuestas[p.id]}
                      </>
                    ) : (
                      <>
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                        Sin responder
                      </>
                    )}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </main>
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 p-4 shadow-2xl">
          <div className="max-w-3xl mx-auto flex justify-between items-center">
            <button
              onClick={() => setShowReview(false)}
              className="px-6 py-3 bg-gray-100 text-gray-700 rounded-xl font-semibold hover:bg-gray-200 transition-colors"
            >
              Volver
            </button>
            <div className="flex items-center gap-4">
              {catalogoObsoleto && <a className="underline" href="/test">Volver a evaluaciones</a>}
              <span className="text-sm text-gray-500">{preguntasRespondidas}/{preguntas.length} completadas</span>
              <button
                onClick={() => setShowConfirm(true)}
                disabled={isSubmitting || catalogoObsoleto}
                className="px-8 py-3 bg-gradient-to-r from-green-600 to-green-500 text-white rounded-xl font-bold hover:from-green-700 hover:to-green-600 disabled:opacity-50 shadow-lg transition-all"
              >
                {isSubmitting ? 'Enviando...' : 'Confirmar y Enviar'}
              </button>
            </div>
          </div>
        </div>

        {showConfirm && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl animate-fade-in-up">
              <div className="text-center mb-6">
                <div className="w-16 h-16 mx-auto bg-yellow-100 rounded-full flex items-center justify-center mb-4">
                  <svg className="w-8 h-8 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <h2 className="text-xl font-bold text-gray-800">¿Finalizar evaluación?</h2>
                <p className="text-gray-500 mt-2 text-sm">
                  Una vez enviado no podrás modificar tus respuestas.
                </p>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowConfirm(false)}
                  className="flex-1 px-4 py-3 text-gray-600 hover:bg-gray-100 rounded-xl font-medium transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleConfirmSubmit}
                  disabled={isSubmitting || catalogoObsoleto}
                  className="flex-1 px-4 py-3 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 disabled:opacity-50 transition-colors"
                >
                  {isSubmitting ? 'Enviando...' : 'Sí, finalizar'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mostrarInstrucciones) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-blue-50 p-4">
        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 w-full max-w-lg overflow-hidden animate-fade-in-up">
          <div className="bg-gradient-to-r from-blue-700 to-indigo-600 p-6 text-white">
            <h1 className="text-2xl font-bold">{test?.nombre || 'Evaluación'}</h1>
            <p className="text-blue-100 text-sm mt-1 opacity-90">
              {esGHQ28 ? 'GHQ-28 — Cuestionario de Salud General' : 'CHASIDE — Orientación Vocacional'}
            </p>
          </div>
          <div className="p-6 space-y-5">
            <div className="flex gap-4">
              <div className="flex-1 bg-blue-50 rounded-xl p-3 text-center">
                <p className="text-2xl font-bold text-blue-700">{test?.preguntas || preguntas.length}</p>
                <p className="text-xs text-blue-600 font-medium mt-0.5">Preguntas</p>
              </div>
              <div className="flex-1 bg-green-50 rounded-xl p-3 text-center">
                <p className="text-2xl font-bold text-green-700">{test?.tiempo || (esGHQ28 ? '15 min' : '30 min')}</p>
                <p className="text-xs text-green-600 font-medium mt-0.5">Tiempo estimado</p>
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
              <h3 className="text-sm font-bold text-amber-800 flex items-center gap-2 mb-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Instrucciones importantes
              </h3>
              <ul className="text-sm text-amber-700 space-y-1.5">
                <li className="flex items-start gap-2">
                  <span className="text-amber-500 mt-0.5">•</span>
                  <span>Responde todas las preguntas con honestidad.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-500 mt-0.5">•</span>
                  <span>Usa las teclas {esGHQ28 ? '1-2-3-4' : '1-2'} para responder rápidamente.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-500 mt-0.5">•</span>
                  <span>Puedes navegar entre preguntas con las flechas ← →.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-500 mt-0.5">•</span>
                  <span>Al finalizar, podrás revisar tus respuestas antes de enviar.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-500 mt-0.5">•</span>
                  <span>Una vez enviado no podrás modificar tus respuestas.</span>
                </li>
              </ul>
            </div>
          </div>
          <div className="p-6 border-t border-gray-100">
            <button
              onClick={beginEvaluation}
              disabled={isStarting || catalogoObsoleto}
              className="w-full py-3.5 bg-gradient-to-r from-blue-700 to-blue-600 hover:from-blue-800 hover:to-blue-700 text-white font-bold rounded-xl transition-all shadow-md hover:shadow-lg active:scale-[0.98]"
            >
              {isStarting ? 'Iniciando…' : 'Comenzar Evaluación'}
            </button>
            {catalogoObsoleto && <a className="mt-3 block text-center underline" href="/test">Volver a evaluaciones</a>}
          </div>
        </div>
      </div>
    );
  }

  if (!pregunta) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 to-blue-50">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin h-10 w-10 border-4 border-blue-600 border-t-transparent rounded-full" role="status">
            <span className="sr-only">Cargando preguntas...</span>
          </div>
          <p className="text-gray-500 text-sm">Preparando evaluación...</p>
        </div>
      </div>
    );
  }

  const numPregunta = preguntaActual + 1;
  const totalPreguntas = preguntas.length;
  const teclas = esGHQ28 ? '1 / 2 / 3 / 4' : '1 / 2';

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50 flex flex-col" ref={mainRef}>
      <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="font-semibold text-gray-700 text-sm hidden sm:inline">{test?.nombre || 'Evaluación'}</span>
            <CountdownTimer
              minutes={minutes}
              deadline={deadline}
              onTimeout={handleTimeout}
            />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-500">
              <span className="font-semibold text-blue-600">{preguntasRespondidas}</span>/{totalPreguntas}
            </span>
            <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${esGHQ28 ? 'bg-violet-100 text-violet-800' : 'bg-blue-100 text-blue-800'}`}>
              {test?.tipo || 'CHASIDE'}
            </span>
          </div>
        </div>
      </header>

      <div className="max-w-4xl mx-auto w-full px-4 pt-4">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-semibold text-gray-500">PROGRESO</span>
          <span className="text-xs text-gray-400 ml-auto">Pregunta {numPregunta} de {totalPreguntas}</span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2.5 mb-6" role="progressbar" aria-valuenow={progreso} aria-valuemin={0} aria-valuemax={100}>
          <div
            className="bg-gradient-to-r from-blue-600 to-indigo-500 h-2.5 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${progreso}%` }}
          />
        </div>
        <div className="flex gap-1 mb-6 overflow-x-auto pb-2">
          {preguntas.map((_, i) => (
            <button
              key={i}
              onClick={() => irAPregunta(i)}
              className={`w-8 h-8 rounded-full text-xs font-bold shrink-0 transition-all border-2 ${
                i === preguntaActual
                  ? 'bg-blue-600 text-white border-blue-600 scale-110'
                  : respuestas[preguntas[i].id]
                    ? 'bg-green-100 text-green-700 border-green-300 hover:bg-green-200'
                    : 'bg-gray-100 text-gray-400 border-gray-200 hover:bg-gray-200'
              }`}
              aria-label={`Ir a pregunta ${i + 1}`}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </div>

      <main className="flex-grow flex items-start justify-center px-4 pb-8">
        <div className="bg-white w-full max-w-3xl rounded-2xl shadow-lg border border-gray-100 p-8 animate-fade-in-up">
          <div className="mb-10">
            <div className="flex items-center gap-3 mb-6">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center text-sm font-bold shadow-md">
                {numPregunta}
              </span>
              <h2 className="text-xl font-bold text-gray-800">{pregunta.texto}</h2>
            </div>

            <div className="space-y-3 ml-1">
              {pregunta.opciones.map((opcion: string, index: number) => {
                const seleccionada = respuestas[pregunta.id] === opcion;
                return (
                  <button
                    key={index}
                    onClick={() => handleSeleccionarOpcion(opcion)}
                    className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 transition-all duration-150 ${
                      seleccionada
                        ? 'border-blue-600 bg-blue-50 text-blue-900 font-semibold shadow-sm'
                        : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50 text-gray-700'
                    }`}
                    aria-pressed={seleccionada}
                  >
                    <span className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
                      seleccionada
                        ? 'border-blue-600 bg-blue-600'
                        : 'border-gray-300'
                    }`}>
                      {seleccionada && (
                        <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </span>
                    <span className="flex-1">{opcion}</span>
                    <span className="text-xs text-gray-400 font-mono shrink-0">{index + 1}</span>
                  </button>
                );
              })}
            </div>

            <p className="text-xs text-gray-400 mt-4 text-center flex items-center justify-center gap-3">
              <span><kbd className="bg-gray-100 px-1.5 py-0.5 rounded text-xs font-mono">{teclas}</kbd> para responder</span>
              <span className="text-gray-200">|</span>
              <span><kbd className="bg-gray-100 px-1.5 py-0.5 rounded text-xs font-mono">&larr;</kbd> <kbd className="bg-gray-100 px-1.5 py-0.5 rounded text-xs font-mono">&rarr;</kbd> para navegar</span>
            </p>
          </div>

          <div className="flex justify-between items-center pt-6 border-t border-gray-100">
            <button
              onClick={anteriorPregunta}
              disabled={preguntaActual === 0}
              className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold transition-all ${
                preguntaActual === 0
                  ? 'text-gray-400 cursor-not-allowed'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
              Anterior
            </button>

            <div className="flex items-center gap-3">
              {preguntaActual === preguntas.length - 1 ? (
                <button
                  onClick={handleFinalizarClick}
                  className="flex items-center gap-2 px-8 py-3 rounded-xl font-bold text-white bg-gradient-to-r from-green-600 to-green-500 hover:from-green-700 hover:to-green-600 shadow-md hover:shadow-lg transition-all active:scale-[0.98]"
                >
                  Revisar Respuestas
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </button>
              ) : (
                <button
                  onClick={siguientePregunta}
                  disabled={!respuestas[pregunta.id]}
                  className={`flex items-center gap-2 px-8 py-3 rounded-xl font-bold text-white transition-all ${
                    !respuestas[pregunta.id]
                      ? 'bg-blue-300 cursor-not-allowed'
                      : 'bg-gradient-to-r from-blue-700 to-blue-600 hover:from-blue-800 hover:to-blue-700 shadow-md hover:shadow-lg active:scale-[0.98]'
                  }`}
                >
                  Siguiente
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};


export const ActiveTest = () => {
  const { id } = useParams<{ id: string }>();
  return <ActiveEvaluation key={id} />;
};
