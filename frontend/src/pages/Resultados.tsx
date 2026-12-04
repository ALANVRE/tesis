import { useState, useEffect, useMemo, useRef } from 'react';
import api, { permissionError } from '../services/api';
import { AdminLayout } from '../components/AdminLayout';
import type { ResultadoData, Perfil, GHQ28Result, ResultadosResponse } from '../types';
import { MAX_PUNTUACION_PERFIL, UMBRAL_GHQ28 } from '../types';

type SortKey = 'estudiante' | 'fechaFinalizacion';
type SortDir = 'asc' | 'desc';
type VistaType = 'cards' | 'tabla';
type FiltroTipo = 'todos' | 'CHASIDE' | 'GHQ28';

const POR_PAGINA = 10;

const COLORES_AREA: Record<string, { border: string; bg: string; bar: string; text: string; light: string }> = {
  C: { border: 'border-l-blue-500', bg: 'bg-blue-500', bar: 'bg-blue-500', text: 'text-blue-700', light: 'bg-blue-50' },
  H: { border: 'border-l-green-500', bg: 'bg-green-500', bar: 'bg-green-500', text: 'text-green-700', light: 'bg-green-50' },
  A: { border: 'border-l-red-500', bg: 'bg-red-500', bar: 'bg-red-500', text: 'text-red-700', light: 'bg-red-50' },
  S: { border: 'border-l-pink-500', bg: 'bg-pink-500', bar: 'bg-pink-500', text: 'text-pink-700', light: 'bg-pink-50' },
  I: { border: 'border-l-orange-500', bg: 'bg-orange-500', bar: 'bg-orange-500', text: 'text-orange-700', light: 'bg-orange-50' },
  D: { border: 'border-l-gray-500', bg: 'bg-gray-500', bar: 'bg-gray-500', text: 'text-gray-700', light: 'bg-gray-50' },
  E: { border: 'border-l-purple-500', bg: 'bg-purple-500', bar: 'bg-purple-500', text: 'text-purple-700', light: 'bg-purple-50' },
};

const GHQ_COLORS: Record<string, { bar: string; text: string; light: string; label: string }> = {
  psicosomaticos: { bar: 'bg-teal-500', text: 'text-teal-700', light: 'bg-teal-50', label: 'Síntomas Psicosomáticos' },
  ansiedad: { bar: 'bg-orange-500', text: 'text-orange-700', light: 'bg-orange-50', label: 'Ansiedad' },
  disfuncionSocial: { bar: 'bg-amber-500', text: 'text-amber-700', light: 'bg-amber-50', label: 'Disfunción Social' },
  depresion: { bar: 'bg-red-500', text: 'text-red-700', light: 'bg-red-50', label: 'Depresión' },
};

const AREA_ORDER: Record<string, number> = { C: 0, H: 1, A: 2, S: 3, I: 4, D: 5, E: 6 };

const esGHQ28 = (res: ResultadoData) =>
  res.tipo === 'GHQ28' ||
  (!Array.isArray(res.perfilVocacional) && res.perfilVocacional && 'psicosomaticos' in res.perfilVocacional);

const formatearFecha = (cadena: string) => {
  const fecha = new Date(cadena);
  return fecha.toLocaleDateString('es-ES', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
};

const ResultadoSkeleton = () => (
  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 animate-pulse">
    <div className="flex justify-between items-start mb-4 pb-4 border-b border-gray-100">
      <div className="space-y-2">
        <div className="h-5 w-40 bg-gray-200 rounded" />
        <div className="h-3 w-28 bg-gray-100 rounded" />
      </div>
      <div className="h-3 w-24 bg-gray-100 rounded" />
    </div>
    <div className="space-y-3">
      <div className="h-4 w-32 bg-gray-200 rounded" />
      <div className="h-3 w-full bg-gray-100 rounded-full" />
      <div className="h-4 w-32 bg-gray-200 rounded" />
      <div className="h-2 w-full bg-gray-100 rounded-full" />
    </div>
  </div>
);

const GHQBar = ({ key_, label, valor, maxValor = 7 }: { key_: string; label: string; valor: number; maxValor?: number }) => {
  const c = GHQ_COLORS[key_];
  const superaUmbral = valor > UMBRAL_GHQ28;
  const pct = Math.min((valor / maxValor) * 100, 100);
  return (
    <div>
      <div className="flex justify-between items-center mb-1">
        <span className={`text-sm font-semibold flex items-center gap-2 ${c.text}`}>
          <span className={`w-2.5 h-2.5 rounded-full ${c.bar}`} />
          {label}
          {superaUmbral && (
            <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">ALTO</span>
          )}
        </span>
        <span className={`text-sm font-bold ${superaUmbral ? 'text-red-600' : 'text-gray-600'}`}>
          {valor}/{maxValor}
        </span>
      </div>
      <div className="w-full bg-gray-100 rounded-full h-2.5 relative">
        <div className={`${c.bar} h-2.5 rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
        <div className="absolute top-0 w-0.5 h-2.5 bg-red-400" style={{ left: `${(UMBRAL_GHQ28 / maxValor) * 100}%` }} />
      </div>
    </div>
  );
};

const exportarPDF = (res: ResultadoData) => {
  const esGHQ = esGHQ28(res);
  const ventana = window.open('', '_blank');
  if (ventana) {
    ventana.document.write(`
      <html>
      <head>
        <title>Resultado - ${res.estudiante}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; padding: 40px; color: #333; line-height: 1.6; }
          h1 { color: #1e40af; font-size: 22px; margin-bottom: 4px; }
          .meta { color: #666; font-size: 13px; margin-bottom: 24px; }
          .tipo { display: inline-block; padding: 2px 10px; border-radius: 12px; font-size: 11px; font-weight: bold; background: #e0e7ff; color: #4338ca; }
          table { width: 100%; border-collapse: collapse; margin-top: 16px; }
          th, td { padding: 8px 12px; text-align: left; border-bottom: 1px solid #e5e7eb; font-size: 13px; }
          th { background: #f9fafb; font-weight: 600; color: #374151; }
          .total { font-weight: bold; font-size: 15px; margin-top: 16px; padding-top: 12px; border-top: 2px solid #1e40af; }
          @media print { body { padding: 20px; } }
        </style>
      </head>
      <body>
        <h1>${res.estudiante}</h1>
        <div class="meta">
          ${res.testNombre} &middot; <span class="tipo">${res.tipo || (esGHQ ? 'GHQ28' : 'CHASIDE')}</span>
          <br>${formatearFecha(res.fechaFinalizacion)}
        </div>
        <table>
          <thead><tr><th>Indicador</th><th>Valor</th></tr></thead>
          <tbody>
            ${
              esGHQ
                ? (() => {
                    const p = res.perfilVocacional as GHQ28Result;
                    const keys: (keyof GHQ28Result)[] = ['psicosomaticos', 'ansiedad', 'disfuncionSocial', 'depresion'];
                    return keys.map(k => `<tr><td>${GHQ_COLORS[k].label}</td><td>${p[k]}/7 ${p[k] > UMBRAL_GHQ28 ? '⚠ ALTO' : ''}</td></tr>`).join('');
                  })()
                : (() => {
                    const perfil = res.perfilVocacional as Perfil[];
                    if (!perfil) return '<tr><td colspan="2">Sin datos</td></tr>';
                    return perfil.map(a =>
                      `<tr><td><strong>${a.letra}</strong> - ${a.areaNombre}</td><td>${a.puntuacionTotal} pts (Interés: ${a.puntosInteres}, Aptitud: ${a.puntosAptitud})</td></tr>`
                    ).join('');
                  })()
            }
          </tbody>
        </table>
        ${
          esGHQ
            ? `<div class="total">Total: ${(res.perfilVocacional as GHQ28Result).total}/28</div>`
            : ''
        }
        <p style="margin-top:32px;font-size:11px;color:#999;border-top:1px solid #e5e7eb;padding-top:12px;">
          Generado el ${new Date().toLocaleString('es-ES')} - Sistema SG-PSI ULEAM
        </p>
      </body>
      </html>
    `);
    ventana.document.close();
    setTimeout(() => ventana.print(), 500);
  }
};

export const Resultados = () => {
  const [resultados, setResultados] = useState<ResultadoData[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [vista, setVista] = useState<VistaType>('cards');
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>('todos');
  const [sortKey, setSortKey] = useState<SortKey>('fechaFinalizacion');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [pagina, setPagina] = useState(1);
  const [expandido, setExpandido] = useState<number | null>(null);
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const fetchIdRef = useRef(0);

  useEffect(() => {
    const fetchId = ++fetchIdRef.current;
    setCargando(true); // eslint-disable-line react-hooks/set-state-in-effect

    const params: Record<string, string> = {
      page: String(pagina),
      limit: String(POR_PAGINA),
    };
    if (filtroTipo !== 'todos') params.tipo = filtroTipo;
    if (busqueda.trim()) params.search = busqueda.trim();
    if (fechaInicio) params.fechaInicio = fechaInicio;
    if (fechaFin) params.fechaFin = fechaFin;

    api.get<ResultadosResponse>('/resultados', { params })
      .then(res => {
        if (fetchId === fetchIdRef.current) {
          setLoadError('');
          setResultados(res.data.data);
          setTotal(res.data.total);
          setTotalPages(res.data.totalPages);
        }
      })
      .catch(error => {
        if (fetchId === fetchIdRef.current) {
          setLoadError(permissionError(error, 'No se pudieron cargar los resultados.'));
          setResultados([]);
          setTotal(0);
          setTotalPages(0);
        }
      })
      .finally(() => {
        if (fetchId === fetchIdRef.current) {
          setCargando(false);
        }
      });
  }, [pagina, busqueda, filtroTipo, fechaInicio, fechaFin]);

  const stats = useMemo(() => {
    const chasideCount = resultados.filter(r => !esGHQ28(r)).length;
    const ghqCount = resultados.filter(r => esGHQ28(r)).length;
    const alertas = resultados.filter(r => {
      if (esGHQ28(r)) {
        const p = r.perfilVocacional as GHQ28Result;
        return p.total > 12;
      }
      return false;
    }).length;
    return { total, chasideCount, ghqCount, alertas };
  }, [resultados, total]);

  const ordenados = useMemo(() => {
    const data = [...resultados];
    data.sort((a, b) => {
      if (sortKey === 'estudiante') {
        return sortDir === 'asc'
          ? a.estudiante.localeCompare(b.estudiante)
          : b.estudiante.localeCompare(a.estudiante);
      }
      const diff = new Date(a.fechaFinalizacion).getTime() - new Date(b.fechaFinalizacion).getTime();
      return sortDir === 'asc' ? diff : -diff;
    });
    return data;
  }, [resultados, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const toggleExpandido = (id: number) => {
    setExpandido(expandido === id ? null : id);
  };

  const cambiarBusqueda = (valor: string) => {
    setBusqueda(valor);
    setPagina(1);
  };

  const cambiarFiltro = (valor: FiltroTipo) => {
    setFiltroTipo(valor);
    setPagina(1);
  };

  const aplicarFechas = () => {
    setPagina(1);
  };

  const limpiarFechas = () => {
    setFechaInicio('');
    setFechaFin('');
    setPagina(1);
  };

  const obtenerPuntaje = (res: ResultadoData): string => {
    if (esGHQ28(res)) {
      const p = res.perfilVocacional as GHQ28Result;
      return `${p.total}/28`;
    }
    const perfil = res.perfilVocacional as Perfil[];
    return perfil?.[0] ? `${perfil[0].puntuacionTotal} pts` : '-';
  };

  const sortIndicator = (key: SortKey) => {
    if (sortKey !== key) return <span className="ml-1 text-gray-300">⇅</span>;
    return <span className="ml-1 text-blue-600">{sortDir === 'asc' ? '↑' : '↓'}</span>;
  };

  const renderDetalleExpandido = (res: ResultadoData) => {
    const esGHQ = esGHQ28(res);
    if (esGHQ) {
      const p = res.perfilVocacional as GHQ28Result;
      return (
        <div>
          {(['psicosomaticos', 'ansiedad', 'disfuncionSocial', 'depresion'] as (keyof GHQ28Result)[]).map(key => (
            <GHQBar key={key} key_={key} label={GHQ_COLORS[key].label} valor={p[key] as number} />
          ))}
          <div className="mt-3 pt-2 border-t border-gray-200 flex justify-between items-center">
            <span className="text-sm font-bold text-gray-700">Total</span>
            <span className={`text-base font-bold ${p.total > 12 ? 'text-red-600' : 'text-gray-800'}`}>{p.total}/28</span>
          </div>
        </div>
      );
    }
    const perfil = res.perfilVocacional as Perfil[];
    if (!perfil) return <div className="text-sm text-gray-500 italic">Sin datos de perfil.</div>;
    return (
      <div className="space-y-2">
        {perfil.map((area) => {
          const c = COLORES_AREA[area.letra] || COLORES_AREA.D;
          return (
            <div key={area.letra}>
              <div className="flex justify-between items-center mb-1">
                <span className={`text-xs font-semibold flex items-center gap-1.5 ${c.text}`}>
                  <span className={`w-2 h-2 rounded-full ${c.bg}`} />
                  {area.letra} - {area.areaNombre}
                </span>
                <span className="text-xs font-bold text-gray-600">{area.puntuacionTotal} pts</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-1.5">
                <div className={`${c.bar} h-1.5 rounded-full`} style={{ width: `${(area.puntuacionTotal / MAX_PUNTUACION_PERFIL) * 100}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const agregarCHASIDE = useMemo(() => {
    const chasideRes = resultados.filter(r => !esGHQ28(r) && Array.isArray(r.perfilVocacional) && r.perfilVocacional.length > 0);
    const conteo: Record<string, number> = {};
    chasideRes.forEach(r => {
      const top = (r.perfilVocacional as Perfil[])[0];
      if (top) {
        conteo[top.letra] = (conteo[top.letra] || 0) + 1;
      }
    });
    const totalLocal = chasideRes.length || 1;
    const letras = Object.keys(conteo).sort((a, b) => (AREA_ORDER[a] ?? 99) - (AREA_ORDER[b] ?? 99));
    return { conteo, total: totalLocal, letras };
  }, [resultados]);

  const agregarGHQ = useMemo(() => {
    const ghqRes = resultados.filter(r => esGHQ28(r) && r.perfilVocacional && 'psicosomaticos' in (r.perfilVocacional as object));
    if (ghqRes.length === 0) return null;
    const sumas: Record<string, number> = { psicosomaticos: 0, ansiedad: 0, disfuncionSocial: 0, depresion: 0, total: 0 };
    ghqRes.forEach(r => {
      const p = r.perfilVocacional as GHQ28Result;
      sumas.psicosomaticos += p.psicosomaticos;
      sumas.ansiedad += p.ansiedad;
      sumas.disfuncionSocial += p.disfuncionSocial;
      sumas.depresion += p.depresion;
      sumas.total += p.total;
    });
    const n = ghqRes.length;
    return {
      promedios: {
        psicosomaticos: +(sumas.psicosomaticos / n).toFixed(1),
        ansiedad: +(sumas.ansiedad / n).toFixed(1),
        disfuncionSocial: +(sumas.disfuncionSocial / n).toFixed(1),
        depresion: +(sumas.depresion / n).toFixed(1),
        total: +(sumas.total / n).toFixed(1),
      },
      totalEstudiantes: n,
    };
  }, [resultados]);

  return (
    <AdminLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800">Resultados de Evaluaciones</h1>
        <p className="text-gray-500 mt-1">Análisis de perfiles vocacionales y de salud de los estudiantes evaluados.</p>
      </div>

      {!cargando && total > 0 && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
              <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Total Evaluaciones</p>
              <p className="text-2xl font-bold text-gray-800 mt-1">{total}</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
              <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">CHASIDE</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">{stats.chasideCount}</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
              <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">GHQ-28</p>
              <p className="text-2xl font-bold text-violet-600 mt-1">{stats.ghqCount}</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
              <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Alertas GHQ-28</p>
              <p className={`text-2xl font-bold mt-1 ${stats.alertas > 0 ? 'text-red-600' : 'text-gray-800'}`}>
                {stats.alertas}
                {stats.alertas > 0 && <span className="ml-2 text-xs font-normal text-red-500">Requieren atención</span>}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between mb-4">
            <div className="flex gap-1 bg-gray-100 p-1 rounded-xl">
              {(['todos', 'CHASIDE', 'GHQ28'] as FiltroTipo[]).map((t) => (
                <button
                  key={t}
                  onClick={() => cambiarFiltro(t)}
                  className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${
                    filtroTipo === t
                      ? 'bg-white text-gray-800 shadow-sm'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {t === 'todos' ? 'Todos' : t === 'CHASIDE' ? 'CHASIDE' : 'GHQ-28'}
                </button>
              ))}
            </div>

            <div className="flex gap-2 items-center w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-none">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  placeholder="Buscar estudiante..."
                  value={busqueda}
                  onChange={(e) => cambiarBusqueda(e.target.value)}
                  className="pl-9 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none w-full sm:w-44"
                />
              </div>

              <div className="flex bg-gray-100 p-0.5 rounded-lg">
                <button
                  onClick={() => setVista('cards')}
                  className={`p-2 rounded-md transition-colors ${vista === 'cards' ? 'bg-white shadow-sm text-gray-800' : 'text-gray-400 hover:text-gray-600'}`}
                  aria-label="Vista tarjetas"
                >
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 16 16">
                    <path d="M1 2.5A1.5 1.5 0 012.5 1h3A1.5 1.5 0 017 2.5v3A1.5 1.5 0 015.5 7h-3A1.5 1.5 0 011 5.5v-3zm8 0A1.5 1.5 0 0110.5 1h3A1.5 1.5 0 0115 2.5v3A1.5 1.5 0 0113.5 7h-3A1.5 1.5 0 019 5.5v-3zm-8 8A1.5 1.5 0 012.5 9h3A1.5 1.5 0 017 10.5v3A1.5 1.5 0 015.5 15h-3A1.5 1.5 0 011 13.5v-3zm8 0A1.5 1.5 0 0110.5 9h3a1.5 1.5 0 011.5 1.5v3a1.5 1.5 0 01-1.5 1.5h-3A1.5 1.5 0 019 13.5v-3z" />
                  </svg>
                </button>
                <button
                  onClick={() => setVista('tabla')}
                  className={`p-2 rounded-md transition-colors ${vista === 'tabla' ? 'bg-white shadow-sm text-gray-800' : 'text-gray-400 hover:text-gray-600'}`}
                  aria-label="Vista tabla"
                >
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 16 16">
                    <path d="M0 2a2 2 0 012-2h12a2 2 0 012 2v12a2 2 0 01-2 2H2a2 2 0 01-2-2V2zm15 2h-4v3h4V4zm0 4h-4v3h4V8zm0 4h-4v3h3a1 1 0 001-1v-2zm-5 3v-3H6v3h4zm-5 0v-3H1v2a1 1 0 001 1h3zm-4-4h4V8H1v3zm0-4h4V4H1v3zm5-3v3h4V4H6zm4 4H6v3h4V8z" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 mb-6 bg-white rounded-xl shadow-sm border border-gray-200 p-3">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Filtrar por fecha</span>
            <input
              type="date"
              value={fechaInicio}
              onChange={(e) => setFechaInicio(e.target.value)}
              className="px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
            <span className="text-gray-400 text-sm">a</span>
            <input
              type="date"
              value={fechaFin}
              onChange={(e) => setFechaFin(e.target.value)}
              className="px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
            <button
              onClick={aplicarFechas}
              className="px-4 py-1.5 bg-blue-600 text-white text-sm font-bold rounded-lg hover:bg-blue-700 transition-colors"
            >
              Aplicar
            </button>
            {(fechaInicio || fechaFin) && (
              <button
                onClick={limpiarFechas}
                className="px-4 py-1.5 bg-gray-100 text-gray-600 text-sm font-semibold rounded-lg hover:bg-gray-200 transition-colors"
              >
                Limpiar
              </button>
            )}
          </div>
        </>
      )}

      {loadError && !cargando ? (
        <p role="alert">{loadError}</p>
      ) : cargando ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((i) => <ResultadoSkeleton key={i} />)}
        </div>
      ) : ordenados.length === 0 ? (
        <div className="bg-white p-16 text-center rounded-2xl shadow-sm border border-gray-200">
          <div className="w-20 h-20 mx-auto bg-gray-50 rounded-full flex items-center justify-center mb-4">
            <svg className="w-10 h-10 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <h3 className="text-xl font-bold text-gray-700 mb-2">
            {busqueda || filtroTipo !== 'todos' || fechaInicio || fechaFin ? 'Sin resultados' : 'No hay resultados aún'}
          </h3>
          <p className="text-gray-500">
            {busqueda || filtroTipo !== 'todos' || fechaInicio || fechaFin
              ? 'Intenta con otros filtros.'
              : 'Los resultados aparecerán aquí cuando los estudiantes completen sus evaluaciones.'}
          </p>
        </div>
      ) : vista === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {ordenados.map((res) => {
            const esGHQ = esGHQ28(res);
            const perfilCHASIDE = !esGHQ ? (res.perfilVocacional as Perfil[] | undefined) : undefined;
            const perfilGHQ = esGHQ ? (res.perfilVocacional as GHQ28Result) : undefined;
            const top1 = perfilCHASIDE?.[0];
            const top2 = perfilCHASIDE?.[1];
            const colorTop1 = top1 ? COLORES_AREA[top1.letra] : COLORES_AREA.C;
            const expandidoActual = expandido === res.id;

            return (
              <div
                key={res.id}
                className={`bg-white rounded-xl shadow-sm border border-gray-200 border-l-4 ${esGHQ ? 'border-l-violet-500' : colorTop1.border} hover:shadow-md transition-all duration-200`}
              >
                <div className="p-6">
                  <div className="flex justify-between items-start mb-4 border-b border-gray-100 pb-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl ${esGHQ ? 'bg-violet-50' : colorTop1.light} flex items-center justify-center`}>
                        {esGHQ ? (
                          <svg className="w-5 h-5 text-violet-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                          </svg>
                        ) : (
                          <span className={`text-lg font-bold ${colorTop1.text}`}>{top1?.letra || '?'}</span>
                        )}
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-gray-800">{res.estudiante}</h3>
                        <p className="text-xs font-medium text-blue-600">{res.testNombre}</p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-xs text-gray-400 bg-gray-50 px-2.5 py-1 rounded-full whitespace-nowrap">
                        {formatearFecha(res.fechaFinalizacion)}
                      </span>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${esGHQ ? 'bg-violet-100 text-violet-700' : 'bg-blue-100 text-blue-700'}`}>
                        {res.tipo || (esGHQ ? 'GHQ28' : 'CHASIDE')}
                      </span>
                    </div>
                  </div>

                  {perfilCHASIDE && (
                    <div>
                      <div className="mb-3">
                        <div className="flex justify-between items-center mb-1.5">
                          <span className="font-bold text-gray-800 flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${colorTop1.bg}`} />
                            {top1?.areaNombre} ({top1?.letra})
                          </span>
                          <span className={`text-sm font-bold ${colorTop1.text}`}>{top1?.puntuacionTotal} pts</span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-2.5">
                          <div className={`${colorTop1.bar} h-2.5 rounded-full transition-all duration-500`} style={{ width: `${((top1?.puntuacionTotal ?? 0) / MAX_PUNTUACION_PERFIL) * 100}%` }} />
                        </div>
                      </div>
                      {top2 && (
                        <div>
                          <div className="flex justify-between items-center mb-1">
                            <span className="font-semibold text-gray-700 flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-gray-400" />
                              {top2.areaNombre} ({top2.letra})
                            </span>
                            <span className="text-sm font-semibold text-gray-600">{top2.puntuacionTotal} pts</span>
                          </div>
                          <div className="w-full bg-gray-100 rounded-full h-2">
                            <div className="bg-gray-400 h-2 rounded-full transition-all duration-500" style={{ width: `${(top2.puntuacionTotal / MAX_PUNTUACION_PERFIL) * 100}%` }} />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {perfilGHQ && (
                    <div>
                      {(['psicosomaticos', 'ansiedad', 'disfuncionSocial', 'depresion'] as (keyof GHQ28Result)[]).map(key => (
                        <GHQBar key={key} key_={key} label={GHQ_COLORS[key].label} valor={perfilGHQ![key] as number} />
                      ))}
                    </div>
                  )}

                  <div className="mt-4 pt-3 border-t border-gray-100 flex justify-between items-center">
                    <button
                      onClick={() => toggleExpandido(res.id)}
                      className="text-sm font-semibold text-blue-600 hover:text-blue-800 transition-colors flex items-center gap-1"
                    >
                      {expandidoActual ? 'Ocultar' : 'Ver más'}
                      <svg className={`w-4 h-4 transition-transform ${expandidoActual ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                    <button
                      onClick={() => exportarPDF(res)}
                      className="text-sm font-semibold text-gray-500 hover:text-gray-700 transition-colors flex items-center gap-1"
                      title="Exportar PDF"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      PDF
                    </button>
                  </div>

                  {expandidoActual && (
                    <div className="mt-4 pt-4 border-t border-gray-100 space-y-3 animate-fade-in-up">
                      {renderDetalleExpandido(res)}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider cursor-pointer select-none hover:text-gray-700 whitespace-nowrap" onClick={() => toggleSort('estudiante')}>
                    Estudiante {sortIndicator('estudiante')}
                  </th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">Test</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider text-center whitespace-nowrap">Tipo</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider cursor-pointer select-none hover:text-gray-700 whitespace-nowrap text-center" onClick={() => toggleSort('fechaFinalizacion')}>
                    Fecha {sortIndicator('fechaFinalizacion')}
                  </th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider text-center whitespace-nowrap">Puntaje</th>
                  <th className="px-4 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {ordenados.map((res) => {
                  const esGHQ = esGHQ28(res);
                  const expandidoActual = expandido === res.id;
                  return (
                    <tr key={res.id} className="hover:bg-blue-50/50 transition-colors">
                      <td className="px-4 py-3.5 font-semibold text-gray-900 whitespace-nowrap">{res.estudiante}</td>
                      <td className="px-4 py-3.5 text-sm text-gray-700 whitespace-nowrap">{res.testNombre}</td>
                      <td className="px-4 py-3.5 text-center">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${esGHQ ? 'bg-violet-100 text-violet-700' : 'bg-blue-100 text-blue-700'}`}>
                          {res.tipo || (esGHQ ? 'GHQ28' : 'CHASIDE')}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-gray-500 text-center whitespace-nowrap">{formatearFecha(res.fechaFinalizacion)}</td>
                      <td className="px-4 py-3.5 text-center font-bold text-gray-800 whitespace-nowrap">{obtenerPuntaje(res)}</td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => toggleExpandido(res.id)}
                            className="text-blue-600 hover:text-blue-800 text-sm font-semibold transition-colors px-2 py-1 rounded-lg hover:bg-blue-50"
                          >
                            {expandidoActual ? 'Ocultar' : 'Ver'}
                          </button>
                          <button
                            onClick={() => exportarPDF(res)}
                            className="text-gray-500 hover:text-gray-700 transition-colors p-1.5 rounded-lg hover:bg-gray-100"
                            title="Exportar PDF"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {expandido !== null && ordenados.find(r => r.id === expandido) && (
                  <tr key={`detail-${expandido}`}>
                    <td colSpan={6} className="px-6 py-4 bg-gray-50 border-b border-gray-200">
                      <div className="max-w-2xl">
                        {renderDetalleExpandido(ordenados.find(r => r.id === expandido)!)}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!cargando && totalPages > 1 && (
        <div className="flex items-center justify-between mt-6">
          <p className="text-sm text-gray-500">
            Página {pagina} de {totalPages} ({total} resultados)
          </p>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPagina(p => Math.max(1, p - 1))}
              disabled={pagina === 1}
              className="px-3 py-1.5 text-sm font-semibold rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Anterior
            </button>
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
              const inicio = Math.max(1, Math.min(pagina - 2, totalPages - 4));
              const page = inicio + i;
              if (page > totalPages) return null;
              return (
                <button
                  key={page}
                  onClick={() => setPagina(page)}
                  className={`w-9 h-9 text-sm font-bold rounded-lg transition-colors ${
                    pagina === page
                      ? 'bg-blue-600 text-white'
                      : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {page}
                </button>
              );
            })}
            <button
              onClick={() => setPagina(p => Math.min(totalPages, p + 1))}
              disabled={pagina === totalPages}
              className="px-3 py-1.5 text-sm font-semibold rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Siguiente
            </button>
          </div>
        </div>
      )}

      {!cargando && total > 0 && (
        <div className="mt-12 mb-8">
          <h2 className="text-2xl font-bold text-gray-800 mb-6">Resumen General</h2>

          {agregarCHASIDE.letras.length > 0 && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
              <h3 className="text-lg font-bold text-gray-800 mb-1">Distribución de Áreas CHASIDE</h3>
              <p className="text-sm text-gray-500 mb-5">
                Cantidad de estudiantes cuya primera área de afinidad es cada letra ({agregarCHASIDE.total} evaluaciones)
              </p>
              <div className="space-y-3">
                {agregarCHASIDE.letras.map((letra) => {
                  const c = COLORES_AREA[letra] || COLORES_AREA.D;
                  const count = agregarCHASIDE.conteo[letra];
                  const pct = (count / agregarCHASIDE.total) * 100;
                  return (
                    <div key={letra}>
                      <div className="flex justify-between items-center mb-1">
                        <span className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                          <span className={`w-3 h-3 rounded-full ${c.bg}`} />
                          {letra}
                        </span>
                        <span className="text-sm font-bold text-gray-600">{count} estudiante{count !== 1 ? 's' : ''}</span>
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-4 relative">
                        <div className={`${c.bar} h-4 rounded-full transition-all duration-700`} style={{ width: `${pct}%` }} />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-white drop-shadow-sm">
                          {pct.toFixed(0)}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {agregarGHQ && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-bold text-gray-800 mb-1">Promedios GHQ-28</h3>
              <p className="text-sm text-gray-500 mb-5">
                Puntajes promedio por subescala en {agregarGHQ.totalEstudiantes} evaluaciones
              </p>
              <div className="space-y-3">
                {(['psicosomaticos', 'ansiedad', 'disfuncionSocial', 'depresion'] as (keyof GHQ28Result)[]).map((key) => (
                  <GHQBar key={key} key_={key} label={GHQ_COLORS[key].label} valor={agregarGHQ!.promedios[key]} maxValor={7} />
                ))}
              </div>
              <div className="mt-4 pt-3 border-t border-gray-100 flex justify-between items-center">
                <span className="text-sm font-bold text-gray-700">Promedio Total</span>
                <span className={`text-lg font-bold ${agregarGHQ.promedios.total > 12 ? 'text-red-600' : 'text-gray-800'}`}>
                  {agregarGHQ.promedios.total}/28
                </span>
              </div>
            </div>
          )}

          {agregarCHASIDE.letras.length === 0 && !agregarGHQ && (
            <div className="bg-white p-10 text-center rounded-xl shadow-sm border border-gray-200">
              <p className="text-gray-500">No hay suficientes datos para mostrar resúmenes agregados.</p>
            </div>
          )}
        </div>
      )}
    </AdminLayout>
  );
};
