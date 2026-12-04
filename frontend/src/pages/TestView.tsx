import { useNavigate, useOutletContext } from 'react-router-dom';
import { useTests } from '../context/TestContext';
import { StudentLayout } from '../components/StudentLayout';
import { Empty, Icon, Notice, PageTitle } from '../components/Interface';

export function TestView() {
  const navigate = useNavigate();
  const identity = useOutletContext<{ nombre: string }>();
  const { tests, loading, loadError } = useTests();
  return (
    <StudentLayout>
      <section className="overview-hero">
        <div>
          <p>Portal estudiantil</p>
          <h2>Hola, {identity?.nombre ?? 'estudiante'}</h2>
          <p>
            Consulta tus evaluaciones asignadas. Antes de empezar, busca un lugar tranquilo y revisa
            las instrucciones de cada actividad.
          </p>
        </div>
        <div className="hero-graphic" aria-hidden="true">
          <Icon name="libro" size={94} />
        </div>
      </section>
      <PageTitle
        title="Mis evaluaciones"
        description={
          tests.length
            ? `${tests.length} ${tests.length === 1 ? 'evaluación asignada' : 'evaluaciones asignadas'}`
            : undefined
        }
      />
      {loadError ? (
        <Notice kind="error">No se pudieron cargar tus evaluaciones.</Notice>
      ) : loading ? (
        <Notice>Cargando evaluaciones…</Notice>
      ) : !tests.length ? (
        <Empty title="Sin evaluaciones asignadas">
          Consulta con la persona responsable de tu grupo si esperabas una evaluación.
        </Empty>
      ) : (
        <section className="record-grid">
          {tests.map((test) => (
            <article className="panel" key={test.id}>
              <div className="actions justify-between">
                <span className="pill">{test.tipo === 'GHQ28' ? 'GHQ-28' : test.tipo}</span>
                <span className="pill neutral">Asignada</span>
              </div>
              <h2 className="mt-4">{test.nombre}</h2>
              <p className="quiet mt-2">{test.descripcion}</p>
              {test.instrucciones && (
                <p className="mt-3 whitespace-pre-wrap">{test.instrucciones}</p>
              )}
              <div className="actions mt-4">
                <span className="pill neutral">
                  <Icon name="reloj" size={15} />
                  {test.tiempo}
                </span>
                <span className="pill neutral">{test.preguntas} preguntas</span>
              </div>
              <button
                type="button"
                className="button button-primary mt-5"
                onClick={() => void navigate(`/test/${test.id}`)}
                aria-label={`Comenzar evaluación ${test.nombre}`}
              >
                Comenzar Evaluación <Icon name="flecha" size={17} />
              </button>
            </article>
          ))}
        </section>
      )}
    </StudentLayout>
  );
}
