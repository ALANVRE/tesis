import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { ToastProvider } from './components/Toast';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PrivateRoute } from './routes/PrivateRoute';
import { Login } from './pages/Login';
import { NotFound } from './pages/NotFound';

const Dashboard = lazy(() =>
  import('./pages/Dashboard').then(({ Dashboard }) => ({ default: Dashboard })),
);
const Cuestionarios = lazy(() =>
  import('./pages/Cuestionarios').then(({ Cuestionarios }) => ({ default: Cuestionarios })),
);
const EditorCuestionario = lazy(() =>
  import('./pages/EditorCuestionario').then(({ EditorCuestionario }) => ({
    default: EditorCuestionario,
  })),
);
const TestView = lazy(() =>
  import('./pages/TestView').then(({ TestView }) => ({ default: TestView })),
);
const ActiveTest = lazy(() =>
  import('./pages/ActiveTest').then(({ ActiveTest }) => ({ default: ActiveTest })),
);
const Resultados = lazy(() =>
  import('./pages/Resultados').then(({ Resultados }) => ({ default: Resultados })),
);
const Estudiantes = lazy(() =>
  import('./pages/Personas').then(({ Estudiantes }) => ({ default: Estudiantes })),
);
const Grupos = lazy(() => import('./pages/Personas').then(({ Grupos }) => ({ default: Grupos })));
const Asignaciones = lazy(() =>
  import('./pages/Personas').then(({ Asignaciones }) => ({ default: Asignaciones })),
);
const PerfilAdmin = lazy(() =>
  import('./pages/Personas').then(({ PerfilAdmin }) => ({ default: PerfilAdmin })),
);

function QuestionRedirect() {
  const { id } = useParams();
  return <Navigate to={`/cuestionarios/${id}?tab=Preguntas`} replace />;
}

function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <ErrorBoundary>
          <Suspense fallback={<p role="status">Cargando página…</p>}>
            <Routes>
              <Route path="/" element={<Login />} />
              <Route element={<PrivateRoute role="admin" />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/cuestionarios" element={<Cuestionarios />} />
                <Route path="/cuestionarios/:id" element={<EditorCuestionario key="edition" />} />
                <Route path="/banco-preguntas" element={<Cuestionarios bank />} />
                <Route path="/preguntas/:id" element={<QuestionRedirect />} />
                <Route path="/estudiantes" element={<Estudiantes />} />
                <Route path="/grupos" element={<Grupos />} />
                <Route path="/asignaciones" element={<Asignaciones />} />
                <Route path="/perfil" element={<PerfilAdmin />} />
                <Route path="/resultados" element={<Resultados />} />
              </Route>
              <Route element={<PrivateRoute role="student" />}>
                <Route path="/test" element={<TestView />} />
                <Route path="/test/:id" element={<ActiveTest />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;
