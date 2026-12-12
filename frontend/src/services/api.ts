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

let invitationTimer: number | undefined;

function leavePrivateSession() {
  clearSession();
  const root = document.getElementById('root');
  if (root) root.hidden = true;
  window.location.replace('/');
}

api.interceptors.response.use(
  (response) => {
    const remaining = Number(response.headers['x-demo-session-seconds']);
    if (Number.isInteger(remaining) && remaining > 0 && remaining <= 3600) {
      window.clearTimeout(invitationTimer);
      invitationTimer = window.setTimeout(leavePrivateSession, remaining * 1000);
    }
    return response;
  },
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const token = getToken();
      if (
        error.response.headers['x-demo-session'] === 'expired' ||
        (token && error.config?.headers.get('Authorization') === `Bearer ${token}`)
      ) {
        window.clearTimeout(invitationTimer);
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
