import { useState, useEffect, useRef } from 'react';

interface CountdownTimerProps {
  minutes: number;
  onTimeout: () => void;
  deadline?: number;
}

export const CountdownTimer = ({ minutes, onTimeout, deadline }: CountdownTimerProps) => {
  const [segundosRestantes, setSegundosRestantes] = useState(minutes * 60);
  const onTimeoutRef = useRef(onTimeout);

  useEffect(() => {
    onTimeoutRef.current = onTimeout;
  }, [onTimeout]);

  useEffect(() => {
    if (deadline === undefined) return;

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSegundosRestantes(remaining);
      if (remaining === 0) {
        clearInterval(timer);
        onTimeoutRef.current();
      }
    };
    const initialTick = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 250);

    return () => {
      clearTimeout(initialTick);
      clearInterval(timer);
    };
  }, [deadline]);

  const totalSegundos = minutes * 60;
  const progreso = totalSegundos > 0 ? Math.min(segundosRestantes / totalSegundos, 1) : 0;
  const mins = Math.floor(segundosRestantes / 60);
  const segs = segundosRestantes % 60;
  const radio = 36;
  const circunferencia = 2 * Math.PI * radio;
  const offset = circunferencia * (1 - progreso);

  const color = segundosRestantes <= 120
    ? '#EF4444'
    : segundosRestantes <= 300
      ? '#F59E0B'
      : '#3B82F6';

  return (
    <div className="relative inline-flex items-center justify-center" role="timer" aria-live="polite" aria-label={`Tiempo restante: ${mins} minutos ${segs} segundos`}>
      <svg width="80" height="80" className="transform -rotate-90">
        <circle cx="40" cy="40" r={radio} fill="none" stroke="#E5E7EB" strokeWidth="6" />
        <circle
          cx="40"
          cy="40"
          r={radio}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circunferencia}
          strokeDashoffset={offset}
          className="transition-all duration-1000 ease-linear"
        />
      </svg>
      <span className={`absolute text-lg font-bold transition-colors ${segundosRestantes <= 120 ? 'text-red-600' : 'text-gray-800'}`}>
        {String(mins).padStart(2, '0')}:{String(segs).padStart(2, '0')}
      </span>
    </div>
  );
};
