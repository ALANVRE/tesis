import { clearSession } from '../services/session';
import { useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';

export const StudentLayout = ({ children }: { children: ReactNode }) => {
  const navigate = useNavigate();

  const handleLogout = () => {
    clearSession();
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50">
      <nav className="bg-gradient-to-r from-blue-800 via-blue-700 to-indigo-800 text-white shadow-lg" aria-label="Navegación estudiantil">
        <div className="max-w-5xl mx-auto px-4 py-3 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center backdrop-blur-sm">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 14l9-5-9-5-9 5 9 5z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
              </svg>
            </div>
            <div>
              <span className="font-bold text-lg leading-tight">Portal Estudiantil</span>
              <span className="block text-xs text-blue-200 font-medium">ULEAM</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden sm:inline-flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-full text-xs font-semibold backdrop-blur-sm border border-white/10">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 14l9-5-9-5-9 5 9 5z" />
              </svg>
              ESTUDIANTE
            </span>
            <button
              onClick={handleLogout}
              className="text-sm bg-white/10 px-4 py-2 rounded-lg hover:bg-white/20 transition-colors font-medium backdrop-blur-sm border border-white/10"
              aria-label="Cerrar sesión"
            >
              Salir
            </button>
          </div>
        </div>
      </nav>
      <main className="max-w-5xl mx-auto p-6 lg:p-8">
        {children}
      </main>
    </div>
  );
};
