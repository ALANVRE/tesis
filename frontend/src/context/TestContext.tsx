import { createContext, useState, useContext, useEffect } from 'react';
import type { ReactNode } from 'react';
import api from '../services/api';
import type { Test } from '../types';

interface TestContextType {
  tests: Test[];
  loading: boolean;
  loadError: boolean;
  recargarTests: () => void;
  getTestById: (id: number) => Test | undefined;
  actualizarTest: (test: Test) => void;
  iniciarEvaluacion: (testId: number, versionCatalogo: string, versionPublicada: number | null) => Promise<string>;
  finalizarEvaluacion: (attemptId: string, respuestas: Record<number, string>) => Promise<void>;
}

const TestContext = createContext<TestContextType | undefined>(undefined);

export const TestProvider = ({ children, role, enabled }: {
  children: ReactNode;
  role: 'admin' | 'student';
  enabled: boolean;
}) => {
  const [version, setVersion] = useState(0);
  const recargarTests = () => setVersion((current) => current + 1);
  const [tests, setTests] = useState<Test[]>([]);

  const [loading, setLoading] = useState(enabled);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const endpoint = role === 'admin' ? '/tests' : '/tests/available';
    void api.get<Test[]>(endpoint, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setTests(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [role, enabled, version]);

  const getTestById = (id: number) => tests.find(t => t.id === id);

  const actualizarTest = (test: Test) => setTests((old) => old.map((row) => row.id === test.id ? test : row));

  const iniciarEvaluacion = async (testId: number, versionCatalogo: string, versionPublicada: number | null) => {
    const { data } = await api.post<{ id: string; versionCatalogo: string; versionPublicada: number | null }>(
      '/resultados/intentos', { testId, versionCatalogo, versionPublicada },
    );
    if (!data?.id || data.versionCatalogo !== versionCatalogo || data.versionPublicada !== versionPublicada) {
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
    <TestContext.Provider value={{ tests, loading, loadError, recargarTests, getTestById, actualizarTest, iniciarEvaluacion, finalizarEvaluacion }}>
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
