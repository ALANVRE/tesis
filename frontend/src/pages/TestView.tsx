import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTests } from '../context/TestContext';
import { StudentLayout } from '../components/StudentLayout';
import api from '../services/api';
import type { Test } from '../types';

const areaColores: Record<string, string> = {
  C: 'border-l-blue-500',
  H: 'border-l-green-500',
  A: 'border-l-red-400',
  S: 'border-l-pink-400',
  I: 'border-l-orange-400',
  D: 'border-l-gray-400',
  E: 'border-l-purple-400',
};

const badgeTipo: Record<string, string> = {
  CHASIDE: 'bg-blue-100 text-blue-700',
  GHQ28: 'bg-violet-100 text-violet-700',
};

export const TestView = () => {
  const navigate = useNavigate();
  const { tests } = useTests();
  const [testsDisponibles, setTestsDisponibles] = useState<Test[]>([]);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    const cargarTestsDisponibles = async () => {
      setCargando(true);
      try {
        const token = localStorage.getItem('token');
        if (token) {
          try {
            const payload = JSON.parse(atob(token.split('.')[1]));
            const studentId = payload.sub;
            const res = await api.get<Test[]>(`/tests/available?studentId=${studentId}`);
            setTestsDisponibles(res.data.filter(t => t.activo));
          } catch {
            setTestsDisponibles(tests.filter(t => t.activo));
          }
        } else {
          setTestsDisponibles(tests.filter(t => t.activo));
        }
      } catch {
        setTestsDisponibles(tests.filter(t => t.activo));
      } finally {
        setCargando(false);
      }
    };
    cargarTestsDisponibles();
  }, [tests]);

  const iniciarTest = (idTest: number) => {
    navigate(`/test/${idTest}`);
  };

  const testCount = testsDisponibles.length;

  return (
    <StudentLayout>
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 mb-8 bg-gradient-to-r from-blue-50 via-white to-white">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shadow-lg shrink-0">
            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
            </svg>
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-800">Bienvenido, Estudiante</h1>
            <p className="text-gray-500 mt-1">
              A continuación, encontrarás las evaluaciones psicométricas disponibles.
              Asegúrate de estar en un lugar tranquilo antes de comenzar.
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 mb-6">
        <div className="w-1 h-7 bg-gradient-to-b from-blue-600 to-indigo-600 rounded-full" aria-hidden="true" />
        <h2 className="text-xl font-bold text-gray-800">
          Evaluaciones Disponibles
          <span className="ml-2 text-sm font-medium text-gray-500 bg-gray-100 px-2.5 py-0.5 rounded-full">{testCount}</span>
        </h2>
      </div>

      {cargando ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-16 text-center">
          <div className="animate-spin h-8 w-8 border-4 border-blue-600 border-t-transparent rounded-full mx-auto mb-4" />
          <p className="text-gray-500">Cargando evaluaciones...</p>
        </div>
      ) : testCount > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {testsDisponibles.map((test, index) => {
            const borderColor = areaColores[Object.keys(areaColores)[index % Object.keys(areaColores).length]] || 'border-l-blue-500';
            return (
              <div
                key={test.id}
                className={`bg-white border border-gray-200 border-l-4 ${borderColor} rounded-2xl p-6 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200`}
              >
                <div className="flex items-start justify-between mb-4">
                  <h3 className="text-xl font-bold text-gray-800">{test.nombre}</h3>
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${badgeTipo[test.tipo] || 'bg-blue-100 text-blue-700'}`}>
                    {test.tipo || 'CHASIDE'}
                  </span>
                </div>

                {test.descripcion && (
                  <p className="text-sm text-gray-500 mb-4 line-clamp-2">{test.descripcion}</p>
                )}

                <div className="flex flex-wrap gap-3 mb-6">
                  <span className="inline-flex items-center gap-1.5 bg-gray-50 text-gray-600 text-sm font-medium px-3 py-1.5 rounded-lg border border-gray-100">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {test.tiempo} aprox.
                  </span>
                  <span className="inline-flex items-center gap-1.5 bg-gray-50 text-gray-600 text-sm font-medium px-3 py-1.5 rounded-lg border border-gray-100">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                    </svg>
                    {test.preguntas} preguntas
                  </span>
                </div>

                <button
                  onClick={() => iniciarTest(test.id)}
                  className="w-full bg-gradient-to-r from-blue-700 to-blue-600 hover:from-blue-800 hover:to-blue-700 text-white font-bold py-3 px-4 rounded-xl transition-all shadow-md hover:shadow-lg active:scale-[0.98]"
                  aria-label={`Comenzar evaluación ${test.nombre}`}
                >
                  <span className="flex items-center justify-center gap-2">
                    Comenzar Evaluación
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                    </svg>
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-16 text-center">
          <div className="w-20 h-20 mx-auto bg-gray-50 rounded-full flex items-center justify-center mb-4">
            <svg className="w-10 h-10 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h3 className="text-2xl font-bold text-gray-800 mt-4">Sin evaluaciones asignadas</h3>
          <p className="text-gray-500 mt-2 max-w-sm mx-auto">
            No tienes evaluaciones asignadas en este momento. Consulta con tu psicólogo o grupo asignado.
          </p>
        </div>
      )}
    </StudentLayout>
  );
};
