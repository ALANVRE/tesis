export const workflowEnabled = import.meta.env.VITE_EVALUATION_WORKFLOW === '1';

export const kinds = {
  unica: 'Selección única',
  multiple: 'Selección múltiple',
  binaria: 'Sí/No',
  likert: 'Escala Likert',
  abierta: 'Respuesta abierta',
} as const;
export type Kind = keyof typeof kinds;
export type Answer = string | string[];
export type Answers = Record<string, Answer>;
export interface Option {
  id: string;
  label: string;
  points?: number;
  value?: number;
}
export interface Question {
  id: string;
  text: string;
  help: string;
  kind: Kind;
  required: boolean;
  options: Option[];
  maxSelection: number | null;
  maxLength: number | null;
}
export interface Draft {
  name: string;
  description: string;
  instructions: string;
  category: string;
  durationMinutes: number | null;
  scored: boolean;
  questions: Question[];
}
export const stateLabels = {
  pendiente: 'Pendiente',
  en_progreso: 'En progreso',
  finalizado: 'Finalizado',
  agotado: 'Tiempo agotado',
  conflicto: 'Revisión necesaria',
};
export type State = keyof typeof stateLabels;

export function message(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'response' in error) {
    const response = error.response as { data?: { message?: string | string[] } } | undefined;
    const reason = response?.data?.message;
    if (typeof reason === 'string') return reason;
    if (Array.isArray(reason)) return reason.join(' ');
  }
  return fallback;
}

export function move<T>(items: T[], index: number, step: number): T[] {
  if (index + step < 0 || index + step >= items.length) return items;
  const next = [...items];
  [next[index], next[index + step]] = [next[index + step], next[index]];
  return next;
}
