import axios from 'axios';
import { clearSession, getToken } from './session';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token && config.url !== '/auth/login') {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function leavePrivateSession() {
  clearSession();
  const root = document.getElementById('root');
  if (root) root.hidden = true;
  window.location.replace('/');
}

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const token = getToken();
      if (token && error.config?.headers.get('Authorization') === `Bearer ${token}`) {
        leavePrivateSession();
      }
    }
    return Promise.reject(error);
  },
);

export function permissionError(error: unknown, fallback: string) {
  return axios.isAxiosError(error) && error.response?.status === 403
    ? 'Tu cuenta no tiene permiso para realizar esta acción.'
    : fallback;
}

export default api;
