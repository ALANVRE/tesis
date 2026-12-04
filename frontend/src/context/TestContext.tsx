import { createContext, useState, useContext, useEffect } from 'react';
import type { ReactNode } from 'react';
import api from '../services/api';
import type { Test, NuevoTest } from '../types';

interface TestContextType {
  tests: Test[];
  loading: boolean;
  loadError: boolean;
  getTestById: (id: number) => Test | undefined;
  toggleTest: (id: number) => Promise<void>;
  agregarTest: (test: NuevoTest) => Promise<void>;
  editarTest: (id: number, test: Partial<Test>) => Promise<void>;
  eliminarTest: (id: number) => Promise<void>;
  iniciarEvaluacion: (testId: number, versionCatalogo: string) => Promise<string>;
  finalizarEvaluacion: (attemptId: string, respuestas: Record<number, string>) => Promise<void>;
}

const TestContext = createContext<TestContextType | undefined>(undefined);

export const TestProvider = ({ children, role }: { children: ReactNode; role: 'admin' | 'student' }) => {
  const [tests, setTests] = useState<Test[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const endpoint = role === 'admin' ? '/tests' : '/tests/available';
    void api.get<Test[]>(endpoint, { signal: controller.signal })
      .then(res => setTests(res.data))
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [role]);

  const getTestById = (id: number) => tests.find(t => t.id === id);

  const toggleTest = async (id: number) => {
    await api.patch(`/tests/${id}/toggle`);
    setTests(prev => prev.map(t => t.id === id ? { ...t, activo: !t.activo } : t));
  };

  const agregarTest = async (nuevoTest: NuevoTest) => {
    const res = await api.post('/tests', nuevoTest);
    setTests(prev => [...prev, { ...res.data, tipo: nuevoTest.tipo ?? 'CHASIDE' }]);
  };

  const editarTest = async (id: number, datosActualizados: Partial<Test>) => {
    await api.patch(`/tests/${id}`, datosActualizados);
    setTests(prev => prev.map(t => t.id === id ? { ...t, ...datosActualizados } : t));
  };

  const eliminarTest = async (id: number) => {
    await api.delete(`/tests/${id}`);
    setTests(prev => prev.filter(t => t.id !== id));
  };

  const iniciarEvaluacion = async (testId: number, versionCatalogo: string) => {
    const { data } = await api.post<{ id: string; versionCatalogo: string }>(
      '/resultados/intentos', { testId, versionCatalogo },
    );
    if (!data?.id || data.versionCatalogo !== versionCatalogo) {
      throw new Error('El servidor no confirmó el inicio de la evaluación');
    }
    return data.id;
  };

  const finalizarEvaluacion = async (attemptId: string, respuestas: Record<number, string>) => {
    const { data } = await api.post<{ id: number }>('/resultados', { attemptId, respuestas });
    if (!Number.isSafeInteger(data?.id) || data.id < 1) {
      throw new Error('El servidor no confirmó el guardado');
    }
  };

  return (
    <TestContext.Provider value={{ tests, loading, loadError, getTestById, toggleTest, agregarTest, editarTest, eliminarTest, iniciarEvaluacion, finalizarEvaluacion }}>
      {children}
    </TestContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useTests = () => {
  const context = useContext(TestContext);
  if (!context) throw new Error('useTests debe usarse dentro de TestProvider');
  return context;
};
