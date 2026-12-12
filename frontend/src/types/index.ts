export interface Test {
  id: number;
  nombre: string;
  descripcion: string;
  activo: boolean;
  tiempo: string;
  preguntas: number;
  tipo: string;
  completado?: boolean;
  instrucciones?: string | null;
  versionPublicada?: number | null;
  versionFecha?: string | null;
  fechaCreacion?: string;
}

export type NuevoTest = Omit<Test, 'id' | 'completado'>;

export interface Grupo {
  id: number;
  nombre: string;
  descripcion: string;
  fechaCreacion: string;
}

export interface Perfil {
  letra: string;
  areaNombre: string;
  puntosInteres: number;
  puntosAptitud: number;
  puntuacionTotal: number;
}

export interface GHQ28Result {
  psicosomaticos: number;
  ansiedad: number;
  disfuncionSocial: number;
  depresion: number;
  total: number;
}

export interface ResultadoData {
  id: number;
  estudiante: string;
  testNombre: string;
  fechaFinalizacion: string;
  tipo?: string;
  resumenPersonalizado?: { puntuado: boolean; obtenido: number | null; maximo: number | null } | null;
  perfilVocacional?: Perfil[] | GHQ28Result;
  versionPublicada?: number | null;
}

export interface Pregunta {
  id: number;
  texto: string;
  opciones: string[];
  area: string;
  tipo: string;
}

export interface PreguntaAdmin extends Pregunta {
  testId: number;
  orden: number;
}

export interface LoginResponse {
  token: string;
  usuario: {
    id: number;
    nombre: string;
    email: string;
    rol: 'admin' | 'student';
  };
}

export interface ApiError {
  message: string;
  status?: number;
}

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

export interface ResultadosResponse {
  data: ResultadoData[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const MAX_PUNTUACION_PERFIL = 28;
export const UMBRAL_GHQ28 = 6;
