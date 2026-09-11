import { useNavigate } from 'react-router-dom';

export const NotFound = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-900 via-blue-900 to-indigo-900">
      <div className="text-center p-8">
        <div className="text-8xl font-black text-white/10 mb-4 select-none">404</div>
        <svg className="w-24 h-24 mx-auto text-blue-400 mb-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M12 2a10 10 0 100 20 10 10 0 000-20z" />
        </svg>
        <h1 className="text-3xl font-bold text-white mb-2">Página no encontrada</h1>
        <p className="text-blue-200 mb-8">La página que buscas no existe o fue movida.</p>
        <button
          onClick={() => navigate('/')}
          className="bg-white text-blue-900 px-8 py-3 rounded-lg font-bold hover:bg-blue-50 transition-colors shadow-lg"
        >
          Volver al inicio
        </button>
      </div>
    </div>
  );
};
