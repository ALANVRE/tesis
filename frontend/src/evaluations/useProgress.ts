import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import api from '../services/api';
import type { Answer } from './model';

type Update = Record<string, Answer | null>;
interface Operation {
  revision: number;
  operacionId: string;
  cambios: Update;
  ultimaPregunta: string;
}
type Status = 'idle' | 'pending' | 'saving' | 'saved' | 'offline' | 'error' | 'conflict';

export function useProgress(
  id: string,
  revision: number,
  updatedAt: string | null,
  initialQuestion: string,
) {
  const [status, setStatus] = useState<Status>(updatedAt ? 'saved' : 'idle');
  const [lastSaved, setLastSaved] = useState(updatedAt);
  const [dirty, setDirty] = useState(false);
  const pending = useRef<Operation | null>(null);
  const changes = useRef<Update>({});
  const position = useRef(initialQuestion);
  const positionChanged = useRef(false);
  const version = useRef(revision);
  const conflict = useRef(false);
  const flight = useRef<Promise<number> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function flush() {
    clearTimeout(timer.current);
    if (flight.current) return flight.current;
    if (conflict.current) return Promise.reject(new Error('Conflicto pendiente'));
    const work = async () => {
      while (pending.current || positionChanged.current || Object.keys(changes.current).length) {
        if (!navigator.onLine) {
          setStatus('offline');
          throw new Error('Sin conexión');
        }
        const operation = pending.current ?? {
          revision: version.current,
          operacionId: crypto.randomUUID(),
          cambios: changes.current,
          ultimaPregunta: position.current,
        };
        if (!pending.current) {
          changes.current = {};
          positionChanged.current = false;
        }
        pending.current = operation;
        setStatus('saving');
        try {
          const { data } = await api.put<{ revision: number; actualizadoEn: string }>(
            `/evaluaciones/intentos/${id}/progreso`,
            operation,
          );
          if (data.revision !== operation.revision + 1 || !data.actualizadoEn)
            throw new Error('Guardado no confirmado');
          version.current = data.revision;
          pending.current = null;
          setLastSaved(data.actualizadoEn);
        } catch (error) {
          conflict.current = axios.isAxiosError(error) && error.response?.status === 409;
          setStatus(conflict.current ? 'conflict' : navigator.onLine ? 'error' : 'offline');
          throw error;
        }
      }
      setDirty(false);
      setStatus('saved');
      return version.current;
    };
    const running = work().finally(() => {
      flight.current = null;
    });
    flight.current = running;
    return running;
  }

  function queue(current: string, change?: [string, Answer | null]) {
    if (change) changes.current[change[0]] = change[1];
    position.current = current;
    positionChanged.current = true;
    setDirty(true);
    if (!flight.current && !conflict.current) {
      setStatus(navigator.onLine ? 'pending' : 'offline');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        void flush().catch(() => {});
      }, 700);
    }
  }

  return { status, lastSaved, dirty, flush, queue };
}
