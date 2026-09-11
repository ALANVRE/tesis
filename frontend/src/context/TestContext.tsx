import { createContext, useState, useContext, useEffect } from 'react';
import type { ReactNode } from 'react';
import api from '../services/api';
import type { Test, NuevoTest } from '../types';

interface TestContextType {
  tests: Test[];
  getTestById: (id: number) => Test | undefined;
  toggleTest: (id: number) => void;
  agregarTest: (test: NuevoTest) => Promise<void>;
  editarTest: (id: number, test: Partial<Test>) => Promise<void>;
  eliminarTest: (id: number) => Promise<void>;
  finalizarEvaluacion: (id: number, nombreTest: string, tipo: string, respuestas: Record<number, string>) => Promise<void>;
}

const TestContext = createContext<TestContextType | undefined>(undefined);

export const TestProvider = ({ children }: { children: ReactNode }) => {
  const [tests, setTests] = useState<Test[]>([]);

  useEffect(() => {
    api.get('/tests')
      .then(res => setTests(res.data))
      .catch(err => console.error("Error cargando tests:", err));
  }, []);

  const getTestById = (id: number) => tests.find(t => t.id === id);

  const toggleTest = async (id: number) => {
    try {
      await api.patch(`/tests/${id}/toggle`);
      setTests(prev => prev.map(t => t.id === id ? { ...t, activo: !t.activo } : t));
    } catch (err) {
      console.error("Error al actualizar estado:", err);
    }
  };

  const agregarTest = async (nuevoTest: NuevoTest) => {
    try {
      const res = await api.post('/tests', nuevoTest);
      setTests(prev => [...prev, { ...res.data, tipo: nuevoTest.tipo ?? 'CHASIDE' }]);
    } catch (err) {
      console.error("Error al crear test:", err);
    }
  };

  const editarTest = async (id: number, datosActualizados: Partial<Test>) => {
    try {
      await api.patch(`/tests/${id}`, datosActualizados);
      setTests(prev => prev.map(t => t.id === id ? { ...t, ...datosActualizados } : t));
    } catch (err) {
      console.error("Error al editar test:", err);
    }
  };

  const eliminarTest = async (id: number) => {
    try {
      await api.delete(`/tests/${id}`);
      setTests(prev => prev.filter(t => t.id !== id));
    } catch (err) {
      console.error("Error al eliminar test:", err);
    }
  };

  const finalizarEvaluacion = async (id: number, nombreTest: string, tipo: string, respuestas: Record<number, string>) => {
    try {
      await api.post('/resultados', {
        testId: id,
        testNombre: nombreTest,
        tipo,
        respuestas,
      });
    } catch (err) {
      console.error("Error al finalizar evaluación:", err);
    }
  };

  return (
    <TestContext.Provider value={{ tests, getTestById, toggleTest, agregarTest, editarTest, eliminarTest, finalizarEvaluacion }}>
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
