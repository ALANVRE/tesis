import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { ToastProvider } from './components/Toast';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PrivateRoute } from './routes/PrivateRoute';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Cuestionarios } from './pages/Cuestionarios';
import { EditorCuestionario } from './pages/EditorCuestionario';
import { TestView } from './pages/TestView';
import { ActiveTest } from './pages/ActiveTest';
import { Resultados } from './pages/Resultados';
import { Estudiantes, Grupos, Asignaciones, PerfilAdmin } from './pages/Personas';
import { NotFound } from './pages/NotFound';

function QuestionRedirect() {
  const { id } = useParams();
  return <Navigate to={`/cuestionarios/${id}?tab=Preguntas`} replace />;
}

function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <ErrorBoundary>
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
        </ErrorBoundary>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;
