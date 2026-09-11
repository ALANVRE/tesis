import { Navigate, Outlet } from 'react-router-dom';

const isTokenValid = (): boolean => {
  const token = localStorage.getItem('token');
  if (!token) return false;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload.exp ? Date.now() < payload.exp * 1000 : true;
  } catch {
    return false;
  }
};

export const PrivateRoute = () => {
  if (!isTokenValid()) {
    localStorage.removeItem('token');
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
};
