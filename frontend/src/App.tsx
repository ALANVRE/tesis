import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ToastProvider } from './components/Toast';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PrivateRoute } from './routes/PrivateRoute';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Preguntas } from './pages/Preguntas';
import { TestView } from './pages/TestView';
import { ActiveTest } from './pages/ActiveTest';
import { Resultados } from './pages/Resultados';
import { NotFound } from './pages/NotFound';

function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <ErrorBoundary>
          <Routes>
            <Route path="/" element={<Login />} />
            <Route element={<PrivateRoute role="admin" />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/preguntas/:testId" element={<Preguntas />} />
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
