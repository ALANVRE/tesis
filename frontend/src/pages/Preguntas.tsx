import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useToast } from '../components/Toast';
import { AdminLayout } from '../components/AdminLayout';
import api from '../services/api';
import type { PreguntaAdmin, Test } from '../types';

const AREAS_CHASIDE = [
  { value: 'C', label: 'C — Administrativas y Contables' },
  { value: 'H', label: 'H — Humanísticas y Sociales' },
  { value: 'A', label: 'A — Artísticas' },
  { value: 'S', label: 'S — Medicina y Ciencias de la Salud' },
  { value: 'I', label: 'I — Ingenierías y Computación' },
  { value: 'D', label: 'D — Defensa y Seguridad' },
  { value: 'E', label: 'E — Ciencias Exactas y Agrarias' },
];

const AREAS_GHQ28 = [
  { value: 'psicosomaticos', label: 'Psicosomáticos' },
  { value: 'ansiedad', label: 'Ansiedad' },
  { value: 'disfuncion_social', label: 'Disfunción Social' },
  { value: 'depresion', label: 'Depresión' },
];

const TIPOS_CHASIDE = [
  { value: 'Aptitud', label: 'Aptitud' },
  { value: 'Interes', label: 'Interés' },
];

const emptyForm = {
  texto: '',
  area: 'C',
  tipo: 'Aptitud',
  opciones: ['Sí', 'No'],
};

export const Preguntas = () => {
  const { testId } = useParams<{ testId: string }>();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const testIdNum = Number(testId);

  const [test, setTest] = useState<Test | null>(null);
  const [preguntas, setPreguntas] = useState<PreguntaAdmin[]>([]);
  const [cargando, setCargando] = useState(true);
  const [form, setForm] = useState(emptyForm);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [mostrarCrear, setMostrarCrear] = useState(false);
  const [eliminando, setEliminando] = useState<PreguntaAdmin | null>(null);
  const [eliminandoTodas, setEliminandoTodas] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const esGHQ28 = test?.tipo === 'GHQ28';
  const areas = esGHQ28 ? AREAS_GHQ28 : AREAS_CHASIDE;
  const tipos = esGHQ28 ? [{ value: 'GHQ28', label: 'GHQ28' }] : TIPOS_CHASIDE;

  const cargarDatos = async () => {
    setCargando(true);
    try {
      const [resTest, resPreguntas] = await Promise.all([
        api.get<Test>(`/tests/${testIdNum}`),
        api.get<PreguntaAdmin[]>(`/preguntas?testId=${testIdNum}`),
      ]);
      setTest(resTest.data);
      setPreguntas(resPreguntas.data);
    } catch {
      addToast('Error al cargar datos', 'error');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, [testIdNum]);

  useEffect(() => {
    setForm(f => ({
      ...f,
      area: esGHQ28 ? 'psicosomaticos' : 'C',
      tipo: esGHQ28 ? 'GHQ28' : 'Aptitud',
      opciones: esGHQ28 ? ['', '', '', ''] : ['Sí', 'No'],
    }));
  }, [esGHQ28]);

  const abrirCrear = () => {
    setEditandoId(null);
    setForm({
      texto: '',
      area: esGHQ28 ? 'psicosomaticos' : 'C',
      tipo: esGHQ28 ? 'GHQ28' : 'Aptitud',
      opciones: esGHQ28 ? ['', '', '', ''] : ['Sí', 'No'],
    });
    setMostrarCrear(true);
  };

  const abrirEditar = (p: PreguntaAdmin) => {
    setEditandoId(p.id);
    setForm({
      texto: p.texto,
      area: p.area,
      tipo: p.tipo,
      opciones: [...p.opciones],
    });
    setMostrarCrear(true);
  };

  const guardar = async () => {
    if (!form.texto.trim()) {
      addToast('El texto de la pregunta es requerido', 'warning');
      return;
    }
    const opcionesFiltradas = form.opciones.filter(o => o.trim());
    if (opcionesFiltradas.length < 2) {
      addToast('Agrega al menos 2 opciones', 'warning');
      return;
    }

    setGuardando(true);
    try {
      const payload = {
        testId: testIdNum,
        texto: form.texto.trim(),
        area: form.area,
        tipo: form.tipo,
        opciones: opcionesFiltradas,
      };

      if (editandoId !== null) {
        await api.patch(`/preguntas/${editandoId}`, payload);
        addToast('Pregunta actualizada', 'success');
      } else {
        await api.post('/preguntas', payload);
        addToast('Pregunta creada', 'success');
      }
      setMostrarCrear(false);
      cargarDatos();
    } catch {
      addToast('Error al guardar pregunta', 'error');
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = async () => {
    if (!eliminando) return;
    try {
      await api.delete(`/preguntas/${eliminando.id}`);
      addToast('Pregunta eliminada', 'info');
      setEliminando(null);
      cargarDatos();
    } catch {
      addToast('Error al eliminar pregunta', 'error');
    }
  };

  const eliminarTodas = async () => {
    try {
      await api.delete(`/preguntas/test/${testIdNum}`);
      addToast('Todas las preguntas eliminadas', 'info');
      setEliminandoTodas(false);
      cargarDatos();
    } catch {
      addToast('Error al eliminar preguntas', 'error');
    }
  };

  const moverPregunta = async (id: number, direccion: 'up' | 'down') => {
    try {
      await api.post(`/preguntas/${id}/move-${direccion}`);
      cargarDatos();
    } catch {
      addToast('Error al mover pregunta', 'error');
    }
  };

  const actualizarOpcion = (index: number, valor: string) => {
    setForm(f => {
      const nuevas = [...f.opciones];
      nuevas[index] = valor;
      return { ...f, opciones: nuevas };
    });
  };

  const agregarOpcion = () => {
    setForm(f => ({ ...f, opciones: [...f.opciones, ''] }));
  };

  const quitarOpcion = (index: number) => {
    setForm(f => ({
      ...f,
      opciones: f.opciones.filter((_, i) => i !== index),
    }));
  };

  if (cargando) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin h-8 w-8 border-4 border-blue-600 border-t-transparent rounded-full" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="flex items-center justify-between mb-8">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <button
              onClick={() => navigate('/dashboard')}
              className="p-2 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <h1 className="text-3xl font-bold text-gray-800">Preguntas del Test</h1>
          </div>
          <p className="text-gray-500 mt-1 ml-12">
            {test?.nombre || 'Test'} — <span className={`font-semibold ${esGHQ28 ? 'text-violet-600' : 'text-blue-600'}`}>{test?.tipo}</span>
            {' '} · {preguntas.length} preguntas
          </p>
        </div>
        <div className="flex items-center gap-2">
          {preguntas.length > 0 && (
            <button
              onClick={() => setEliminandoTodas(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-red-50 text-red-600 hover:bg-red-100 font-medium text-sm rounded-xl transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              Eliminar todas
            </button>
          )}
          <button
            onClick={abrirCrear}
            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl shadow-sm transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
            </svg>
            Agregar Pregunta
          </button>
        </div>
      </div>

      {preguntas.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12 text-center">
          <div className="w-16 h-16 mx-auto bg-gray-100 rounded-full flex items-center justify-center mb-4">
            <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-gray-700 mb-1">Sin preguntas</h3>
          <p className="text-gray-500 text-sm mb-4">Este test aún no tiene preguntas. Agrega una para comenzar.</p>
          <button
            onClick={abrirCrear}
            className="px-5 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition-colors"
          >
            Agregar primera pregunta
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider w-12 text-center">#</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Texto</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Opciones</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Área</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Tipo</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {preguntas.map((p, idx) => (
                  <tr key={p.id} className="hover:bg-blue-50/50 transition-colors">
                    <td className="px-4 py-4 text-center">
                      <span className="w-7 h-7 rounded-full bg-gray-100 text-gray-600 flex items-center justify-center text-xs font-bold mx-auto">
                        {p.orden ?? idx + 1}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-sm text-gray-800 line-clamp-2 max-w-md">{p.texto}</p>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-1">
                        {p.opciones.map((o, i) => (
                          <span key={i} className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded text-xs font-medium">
                            {o}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className="px-2.5 py-1 bg-blue-50 text-blue-700 rounded-lg text-xs font-bold">
                        {p.area}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                        p.tipo === 'Interes' ? 'bg-green-50 text-green-700' :
                        p.tipo === 'Aptitud' ? 'bg-amber-50 text-amber-700' :
                        'bg-violet-50 text-violet-700'
                      }`}>
                        {p.tipo}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => moverPregunta(p.id, 'up')}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 disabled:opacity-30 transition-colors"
                          title="Subir"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 15l7-7 7 7" />
                          </svg>
                        </button>
                        <button
                          onClick={() => moverPregunta(p.id, 'down')}
                          disabled={idx === preguntas.length - 1}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 disabled:opacity-30 transition-colors"
                          title="Bajar"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                        <button
                          onClick={() => abrirEditar(p)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                          title="Editar"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => setEliminando(p)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          title="Eliminar"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {mostrarCrear && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl mx-4 overflow-hidden animate-fade-in-up max-h-[85vh] flex flex-col">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between shrink-0">
              <h2 className="text-xl font-bold text-gray-800">{editandoId ? 'Editar Pregunta' : 'Nueva Pregunta'}</h2>
              <button onClick={() => setMostrarCrear(false)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Texto de la pregunta *</label>
                <textarea
                  value={form.texto}
                  onChange={(e) => setForm(f => ({ ...f, texto: e.target.value }))}
                  rows={3}
                  placeholder="Escribe el enunciado de la pregunta..."
                  className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none resize-none text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Área</label>
                  <select
                    value={form.area}
                    onChange={(e) => setForm(f => ({ ...f, area: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                  >
                    {areas.map(a => (
                      <option key={a.value} value={a.value}>{a.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Tipo</label>
                  <select
                    value={form.tipo}
                    onChange={(e) => setForm(f => ({ ...f, tipo: e.target.value }))}
                    className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                  >
                    {tipos.map(t => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                  Opciones {esGHQ28 ? '(4 requeridas)' : '(2 requeridas)'}
                </label>
                <div className="space-y-2">
                  {form.opciones.map((opcion, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center text-xs font-bold shrink-0">
                        {i + 1}
                      </span>
                      <input
                        type="text"
                        value={opcion}
                        onChange={(e) => actualizarOpcion(i, e.target.value)}
                        placeholder={`Opción ${i + 1}`}
                        className="flex-1 px-3 py-2 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                      />
                      {form.opciones.length > 2 && (
                        <button
                          onClick={() => quitarOpcion(i)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      )}
                    </div>
                  ))}
                  {form.opciones.length < 6 && (
                    <button
                      onClick={agregarOpcion}
                      className="flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 font-medium"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                      </svg>
                      Agregar opción
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-gray-100 flex justify-end gap-3 shrink-0">
              <button
                onClick={() => setMostrarCrear(false)}
                className="px-5 py-2.5 text-sm font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={guardar}
                disabled={guardando}
                className="px-5 py-2.5 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-sm disabled:opacity-50"
              >
                {guardando ? 'Guardando...' : editandoId ? 'Guardar Cambios' : 'Crear Pregunta'}
              </button>
            </div>
          </div>
        </div>
      )}

      {eliminando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden animate-fade-in-up">
            <div className="p-6 text-center">
              <div className="w-16 h-16 mx-auto bg-red-100 rounded-full flex items-center justify-center mb-4">
                <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-gray-800 mb-2">Eliminar Pregunta</h2>
              <p className="text-gray-500 text-sm line-clamp-2">
                "{eliminando.texto}"
              </p>
            </div>
            <div className="p-6 border-t border-gray-100 flex gap-3">
              <button
                onClick={() => setEliminando(null)}
                className="flex-1 px-4 py-3 text-gray-600 hover:bg-gray-100 rounded-xl font-medium transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={eliminar}
                className="flex-1 px-4 py-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-colors"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {eliminandoTodas && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden animate-fade-in-up">
            <div className="p-6 text-center">
              <div className="w-16 h-16 mx-auto bg-red-100 rounded-full flex items-center justify-center mb-4">
                <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-gray-800 mb-2">Eliminar todas las preguntas</h2>
              <p className="text-gray-500 text-sm">
                Se eliminarán <span className="font-semibold">{preguntas.length} preguntas</span> de este test. Esta acción no se puede deshacer.
              </p>
            </div>
            <div className="p-6 border-t border-gray-100 flex gap-3">
              <button
                onClick={() => setEliminandoTodas(false)}
                className="flex-1 px-4 py-3 text-gray-600 hover:bg-gray-100 rounded-xl font-medium transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={eliminarTodas}
                className="flex-1 px-4 py-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-colors"
              >
                Eliminar todas
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};
