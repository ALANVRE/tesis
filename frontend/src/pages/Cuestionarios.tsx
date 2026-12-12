import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminLayout } from '../components/AdminLayout';
import { Empty, Icon, Notice, PageTitle } from '../components/Interface';
import { workflowEnabled } from '../evaluations/model';
import { useTests } from '../context/TestContext';

export function Cuestionarios({ bank = false }: { bank?: boolean }) {
  const { tests, loading, loadError } = useTests();
  const [search, setSearch] = useState('');
  const shown = tests.filter((test) =>
    `${test.nombre} ${test.tipo}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <AdminLayout>
      <PageTitle
        title={bank ? 'Banco de preguntas' : 'Cuestionarios'}
        description={
          bank
            ? 'Selecciona un instrumento para consultar o preparar cambios en sus preguntas.'
            : 'Consulta las versiones vigentes y gestiona los cambios mediante borradores.'
        }
      />
      {workflowEnabled && !bank && <Link className="button button-primary mb-4" to="/cuestionarios/nuevo">+ Nuevo cuestionario</Link>}
      <label className="field mb-5 max-w-sm">
        <span>Buscar instrumento</span>
        <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      {loading && <Notice>Cargando cuestionarios…</Notice>}
      {loadError && <Notice kind="error">No se pudieron cargar los cuestionarios.</Notice>}
      {!loading && !loadError && !shown.length && <Empty title="Sin cuestionarios para mostrar" />}
      <div className="record-grid">
        {shown.map((test) => (
          <article className="panel" key={test.id}>
            <div className="actions justify-between">
              <span className="pill">{test.tipo === 'GHQ28' ? 'GHQ-28' : test.tipo}</span>
              <span className={`pill ${test.activo ? '' : 'neutral'}`}>
                {test.activo ? 'Activo' : 'Inactivo'}
              </span>
            </div>
            <h2 className="mt-4">{test.nombre}</h2>
            <p className="quiet mt-2">{test.descripcion}</p>
            {test.versionFecha && (
              <p className="quiet mt-2 text-sm">
                Actualizado el {new Date(test.versionFecha).toLocaleDateString('es-EC')}
              </p>
            )}
            <div className="actions mt-4 text-sm">
              <span className="pill neutral">
                <Icon name="preguntas" size={15} />
                {test.preguntas} preguntas
              </span>
              <span className="pill neutral">
                <Icon name="reloj" size={15} />
                {test.tiempo}
              </span>
              <span className="pill neutral">
                {test.versionPublicada ? `Versión ${test.versionPublicada}` : test.tipo === 'PERSONALIZADO' ? 'Borrador' : 'Versión inicial'}
              </span>
            </div>
            {workflowEnabled && test.tipo === 'PERSONALIZADO' && (
              <Link className="button button-primary mt-4" to={'/cuestionarios/personalizados/' + test.id}>Ver y editar</Link>
            )}
            {(test.tipo === 'CHASIDE' || test.tipo === 'GHQ28') && (
              <div className="actions mt-5">
                <Link
                  className="button button-primary"
                  to={`/cuestionarios/${test.id}${bank ? '?tab=Preguntas' : ''}`}
                >
                  {bank ? 'Administrar preguntas' : 'Ver y editar'} <Icon name="flecha" size={17} />
                </Link>
                {!bank && (
                  <>
                    <Link className="button" to={`/cuestionarios/${test.id}?tab=Vista%20previa`}>
                      Vista previa
                    </Link>
                    <Link className="button" to={`/cuestionarios/${test.id}?tab=Versiones`}>
                      Versiones
                    </Link>
                  </>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
    </AdminLayout>
  );
}
