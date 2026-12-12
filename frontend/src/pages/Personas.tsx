import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { AdminLayout } from '../components/AdminLayout';
import { Confirm, Empty, Notice, PageTitle } from '../components/Interface';
import { useTests } from '../context/TestContext';
import api, { permissionError } from '../services/api';
import type { Grupo } from '../types';

type Student = { id: number; nombre: string; email: string; grupoId: number | null };
type StudentPage = { data: Student[]; page: number; totalPages: number };
type Member = { id: number; nombre: string; email: string };
type Recipient = { id: number; nombre: string; assignmentId: number };
type Status = { id: number; nombre: string; asignado: boolean; completados: number };

function useResource<T>(path: string | null) {
  const [record, setRecord] = useState<{ path: string; data?: T; failed?: boolean }>();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    void api
      .get<T>(path, { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setRecord({ path, data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setRecord({ path, failed: true });
      });
    return () => controller.abort();
  }, [path, revision]);
  return {
    data: record?.path === path ? record?.data : undefined,
    failed: record?.path === path && record?.failed,
    refresh: () => setRevision((v) => v + 1),
  };
}

export function Estudiantes() {
  const groups = useResource<Grupo[]>('/grupos');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ search: '', group: '', page: 1 });
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((current) =>
        current.search === search ? current : { ...current, search, page: 1 },
      );
    }, 200);
    return () => window.clearTimeout(timer);
  }, [search]);
  const params = new URLSearchParams({ page: String(filters.page) });
  if (filters.search) params.set('search', filters.search);
  if (filters.group) params.set('group', filters.group);
  const studentPage = useResource<StudentPage>(`/auth/students/page?${params}`);
  const [selected, setSelected] = useState<Student>();
  const [edit, setEdit] = useState<{ student: Student; grupoId: string }>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const detail = useResource<Status[]>(
    selected ? `/gestion/estudiantes/${selected.id}/evaluaciones` : null,
  );
  const current = studentPage.data?.page ?? 1;
  const pageCount = studentPage.data?.totalPages ?? 1;
  async function assignGroup() {
    if (!edit) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.patch(`/auth/students/${edit.student.id}/grupo`, {
        grupoId: edit.grupoId ? Number(edit.grupoId) : null,
      });
      studentPage.refresh();
      detail.refresh();
      setEdit(undefined);
      setMessage('Grupo actualizado.');
    } catch (e) {
      setError(permissionError(e, 'No se pudo actualizar el grupo.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <AdminLayout>
      <PageTitle
        title="Estudiantes"
        description="Consulta sus grupos, asignaciones y evaluaciones realizadas."
      />
      {(studentPage.failed || groups.failed || error) && (
        <Notice kind="error">{error || 'No se pudieron cargar los datos.'}</Notice>
      )}
      {message && <Notice kind="success">{message}</Notice>}
      <div className="record-grid mb-4">
        <label className="field">
          <span>Buscar estudiante</span>
          <input
            className="input"
            value={search}
            maxLength={150}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Grupo</span>
          <select
            className="input"
            value={filters.group}
            onChange={(e) => {
              const group = e.target.value;
              setFilters((current) => ({ ...current, group, page: 1 }));
            }}
          >
            <option value="">Todos</option>
            <option value="none">Sin grupo</option>
            {groups.data?.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!studentPage.data && !studentPage.failed && <Notice>Cargando estudiantes…</Notice>}
      {studentPage.data && !studentPage.data.data.length && (
        <Empty title="No se encontraron estudiantes" />
      )}
      {!!studentPage.data?.data.length && (
        <div className="panel">
          <div
            className="table-wrap"
            tabIndex={0}
            aria-label="Tabla de estudiantes con desplazamiento"
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Correo</th>
                  <th scope="col">Grupo</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {studentPage.data.data.map((s) => (
                  <tr key={s.id}>
                    <td>{s.nombre}</td>
                    <td>{s.email}</td>
                    <td>{groups.data?.find((g) => g.id === s.grupoId)?.nombre ?? 'Sin grupo'}</td>
                    <td>
                      <div className="actions">
                        <button className="button" onClick={() => setSelected(s)}>
                          Evaluaciones
                        </button>
                        <button
                          className="button"
                          disabled={!groups.data}
                          onClick={() => setEdit({ student: s, grupoId: String(s.grupoId ?? '') })}
                        >
                          Editar grupo
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions mt-4">
            <button
              className="button"
              disabled={current <= 1}
              onClick={() => setFilters((state) => ({ ...state, page: current - 1 }))}
            >
              Anterior
            </button>
            <span className="quiet">
              Página {current} de {pageCount}
            </span>
            <button
              className="button"
              disabled={current >= pageCount}
              onClick={() => setFilters((state) => ({ ...state, page: current + 1 }))}
            >
              Siguiente
            </button>
          </div>
        </div>
      )}
      {selected && (
        <section className="panel mt-4">
          <div className="actions justify-between">
            <h2>Evaluaciones de {selected.nombre}</h2>
            <button className="button" onClick={() => setSelected(undefined)}>
              Cerrar detalle
            </button>
          </div>
          {detail.failed ? (
            <Notice kind="error">No se pudieron cargar las evaluaciones.</Notice>
          ) : !detail.data ? (
            <Notice>Cargando evaluaciones…</Notice>
          ) : !detail.data.length ? (
            <p className="quiet mt-3">No hay asignaciones ni intentos identificados.</p>
          ) : (
            <ul className="space-y-2 mt-3">
              {detail.data.map((item) => (
                <li key={item.id}>
                  <strong>{item.nombre}</strong> ·{' '}
                  {item.asignado ? 'Asignada' : 'Sin asignación actual'} · {item.completados}{' '}
                  completadas
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {edit && (
        <Confirm
          title="Actualizar grupo"
          confirm="Guardar grupo"
          busy={busy}
          onClose={() => setEdit(undefined)}
          onConfirm={() => void assignGroup()}
        >
          <label className="field">
            <span>Grupo de {edit.student.nombre}</span>
            <select
              className="input"
              value={edit.grupoId}
              onChange={(e) => setEdit({ ...edit, grupoId: e.target.value })}
            >
              <option value="">Sin grupo</option>
              {groups.data?.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nombre}
                </option>
              ))}
            </select>
          </label>
        </Confirm>
      )}
    </AdminLayout>
  );
}

export function Grupos() {
  const groups = useResource<Grupo[]>('/grupos');
  const [search, setSearch] = useState('');
  const [inspection, setInspection] = useState<Grupo>();
  const [editor, setEditor] = useState<{ id?: number; nombre: string; descripcion: string }>();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const members = useResource<Member[]>(inspection ? `/grupos/${inspection.id}/students` : null);
  const shown =
    groups.data?.filter((g) =>
      `${g.nombre} ${g.descripcion}`.toLowerCase().includes(search.toLowerCase()),
    ) ?? [];
  async function save() {
    if (!editor) return;
    const payload = { nombre: editor.nombre.trim(), descripcion: editor.descripcion.trim() };
    if (!payload.nombre) return;
    setBusy(true);
    setError('');
    try {
      if (editor.id) await api.patch(`/grupos/${editor.id}`, payload);
      else await api.post('/grupos', payload);
      groups.refresh();
      setEditor(undefined);
      setConfirm(false);
      setMessage('Grupo guardado.');
    } catch (e) {
      setError(permissionError(e, 'No se pudo guardar el grupo.'));
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AdminLayout>
      <PageTitle
        title="Grupos"
        description="Organiza los grupos y consulta sus estudiantes."
        action={
          <button
            className="button button-primary"
            onClick={() => setEditor({ nombre: '', descripcion: '' })}
          >
            Crear grupo
          </button>
        }
      />
      {(error || groups.failed) && (
        <Notice kind="error">{error || 'No se pudieron cargar los grupos.'}</Notice>
      )}
      {message && <Notice kind="success">{message}</Notice>}
      {editor && (
        <form
          className="panel grid gap-3 mb-4 max-w-xl"
          onSubmit={(e) => {
            e.preventDefault();
            if (editor.nombre.trim()) setConfirm(true);
          }}
        >
          <h2>{editor.id ? 'Editar grupo' : 'Nuevo grupo'}</h2>
          <label className="field">
            <span>Nombre</span>
            <input
              className="input"
              required
              maxLength={120}
              value={editor.nombre}
              onChange={(e) => setEditor({ ...editor, nombre: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Descripción</span>
            <textarea
              className="input"
              value={editor.descripcion}
              onChange={(e) => setEditor({ ...editor, descripcion: e.target.value })}
            />
          </label>
          <div className="actions">
            <button className="button button-primary">Revisar cambios</button>
            <button className="button" type="button" onClick={() => setEditor(undefined)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      {confirm && (
        <Confirm
          title="Guardar grupo"
          confirm="Confirmar"
          busy={busy}
          onClose={() => setConfirm(false)}
          onConfirm={() => void save()}
        >
          Se guardará «{editor?.nombre}».
        </Confirm>
      )}
      <label className="field max-w-sm mb-4">
        <span>Buscar grupo</span>
        <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      {!groups.data && !groups.failed && <Notice>Cargando grupos…</Notice>}
      {!!groups.data && !shown.length && <Empty title="No se encontraron grupos" />}
      <div className="record-grid">
        {shown.map((g) => (
          <article className="panel" key={g.id}>
            <h2>{g.nombre}</h2>
            <p className="quiet mt-2">{g.descripcion}</p>
            <div className="actions mt-4">
              <button className="button" onClick={() => setInspection(g)}>
                Ver integrantes
              </button>
              <button
                className="button"
                onClick={() =>
                  setEditor({ id: g.id, nombre: g.nombre, descripcion: g.descripcion ?? '' })
                }
              >
                Editar
              </button>
            </div>
          </article>
        ))}
      </div>
      {inspection && (
        <section className="panel mt-4">
          <div className="actions justify-between">
            <h2>{inspection.nombre}</h2>
            <button className="button" onClick={() => setInspection(undefined)}>
              Cerrar detalle
            </button>
          </div>
          {members.failed ? (
            <Notice kind="error">No se pudieron cargar los integrantes.</Notice>
          ) : !members.data ? (
            <Notice>Cargando integrantes…</Notice>
          ) : !members.data.length ? (
            <p className="quiet">El grupo está vacío.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {members.data.map((m) => (
                <li key={m.id}>
                  {m.nombre} <span className="quiet">{m.email}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </AdminLayout>
  );
}

function AssignmentList({
  testId,
  kind,
  onRemove,
}: {
  testId: string;
  kind: 'grupo' | 'estudiante';
  onRemove: (recipient: Recipient) => void;
}) {
  const title = kind === 'grupo' ? 'Grupos asignados' : 'Estudiantes asignados';
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [cursors, setCursors] = useState([0]);
  const params = new URLSearchParams({ kind, after: String(cursors.at(-1)) });
  if (search) params.set('search', search);
  const { data, failed } = useResource<{ data: Recipient[]; total: number; next: number | null }>(
    `/grupos/assignments/${testId}?${params}`,
  );
  return (
    <section className="panel">
      <h2>{title}</h2>
      <form
        className="actions mt-3"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(draft);
          setCursors([0]);
        }}
      >
        <label className="field">
          Filtrar {kind === 'grupo' ? 'grupos' : 'estudiantes'} asignados
          <input
            className="input"
            value={draft}
            maxLength={150}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        <button className="button">Filtrar</button>
      </form>
      {failed && <Notice kind="error">No se pudieron cargar las asignaciones.</Notice>}
      {!data && !failed && <Notice>Cargando asignaciones…</Notice>}
      {data && (
        <>
          {data.data.length === 0 ? (
            <p className="quiet mt-3">Sin asignaciones en esta página.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data.data.map((recipient) => (
                <li key={recipient.assignmentId} className="actions justify-between">
                  {recipient.nombre}
                  <button className="button" onClick={() => onRemove(recipient)}>
                    Retirar
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="actions mt-4">
            <button
              className="button"
              disabled={cursors.length === 1}
              onClick={() => setCursors((stack) => stack.slice(0, -1))}
            >
              Anterior
            </button>
            <span className="quiet" aria-live="polite">
              Página {cursors.length} · {data.total} asignaciones
            </span>
            <button
              className="button"
              disabled={data.next === null}
              onClick={() => {
                if (data.next !== null) {
                  const next = data.next;
                  setCursors((stack) => [...stack, next]);
                }
              }}
            >
              Siguiente
            </button>
          </div>
        </>
      )}
    </section>
  );
}

export function Asignaciones() {
  const { tests } = useTests();
  const groups = useResource<Grupo[]>('/grupos');
  const [testId, setTestId] = useState('');
  const [kind, setKind] = useState<'grupos' | 'estudiantes'>('grupos');
  const [target, setTarget] = useState('');
  const [operation, setOperation] = useState<'assign' | Recipient>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const [recipientSearch, setRecipientSearch] = useState('');
  const [recipientPage, setRecipientPage] = useState(1);
  const recipientParams = new URLSearchParams({
    page: String(recipientPage),
    limit: '20',
    search: recipientSearch,
  });
  const students = useResource<StudentPage>(
    kind === 'estudiantes' && testId ? `/auth/students/page?${recipientParams}` : null,
  );
  const recipients = kind === 'grupos' ? groups.data : students.data?.data;
  async function apply() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (operation === 'assign') {
        const { data } = await api.post<{ created: number }>('/grupos/assignments', {
          testId: Number(testId),
          [kind === 'grupos' ? 'grupoIds' : 'estudianteIds']: [Number(target)],
        });
        setMessage(
          data.created ? 'Asignación guardada.' : 'El destinatario ya tiene esta asignación.',
        );
      } else if (operation) {
        await api.delete(`/grupos/assignments/${operation.assignmentId}`);
        setMessage('Asignación retirada.');
      }
      setRevision((value) => value + 1);
      setOperation(undefined);
      setTarget('');
    } catch (e) {
      setError(permissionError(e, 'No se pudo cambiar la asignación.'));
      setOperation(undefined);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AdminLayout>
      <PageTitle
        title="Asignaciones"
        description="Da acceso a cuestionarios por grupo o a un estudiante concreto."
      />
      {(error || groups.failed || students.failed) && (
        <Notice kind="error">
          {error || 'No se pudieron cargar las asignaciones o sus destinatarios.'}
        </Notice>
      )}
      {message && <Notice kind="success">{message}</Notice>}
      <form
        className="panel grid gap-4 mb-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (testId && target) setOperation('assign');
        }}
      >
        <label className="field">
          <span>Cuestionario</span>
          <select
            className="input"
            required
            value={testId}
            onChange={(e) => {
              setTestId(e.target.value);
              setTarget('');
            }}
          >
            <option value="">Seleccionar</option>
            {tests.filter((t) => t.tipo !== 'PERSONALIZADO' || !!t.versionPublicada).map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </select>
        </label>
        <div className="record-grid">
          <label className="field">
            <span>Asignar a</span>
            <select
              className="input"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as typeof kind);
                setTarget('');
              }}
            >
              <option value="grupos">Grupo</option>
              <option value="estudiantes">Estudiante</option>
            </select>
          </label>
          <label className="field">
            <span>Destinatario</span>
            <select
              className="input"
              required
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              <option value="">Seleccionar</option>
              {recipients?.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nombre}
                </option>
              ))}
            </select>
          </label>
        </div>
        {kind === 'estudiantes' && testId && (
          <div className="actions">
            <label className="field">
              Buscar destinatario
              <input
                className="input"
                maxLength={150}
                value={recipientSearch}
                onChange={(e) => {
                  setTarget('');
                  setRecipientPage(1);
                  setRecipientSearch(e.target.value);
                }}
              />
            </label>
            <button
              type="button"
              className="button"
              disabled={!students.data || students.data.page <= 1}
              onClick={() => {
                setTarget('');
                setRecipientPage((page) => page - 1);
              }}
            >
              Anterior
            </button>
            <button
              type="button"
              className="button"
              disabled={!students.data || students.data.page >= students.data.totalPages}
              onClick={() => {
                setTarget('');
                setRecipientPage((page) => page + 1);
              }}
            >
              Siguiente
            </button>
            {!students.data && !students.failed && <Notice>Cargando destinatarios…</Notice>}
          </div>
        )}
        <div>
          <button className="button button-primary" disabled={!testId || !target}>
            Revisar asignación
          </button>
        </div>
      </form>
      {testId && (
        <div key={`${testId}:${revision}`} className="record-grid">
          <AssignmentList testId={testId} kind="grupo" onRemove={setOperation} />
          <AssignmentList testId={testId} kind="estudiante" onRemove={setOperation} />
        </div>
      )}
      {operation && (
        <Confirm
          title={operation === 'assign' ? 'Confirmar asignación' : 'Retirar asignación'}
          confirm={operation === 'assign' ? 'Asignar' : 'Retirar'}
          busy={busy}
          onClose={() => setOperation(undefined)}
          onConfirm={() => void apply()}
        >
          {operation === 'assign'
            ? `Destinatario: ${recipients?.find((r) => String(r.id) === target)?.nombre ?? ''}.`
            : `Retirar el acceso de ${operation.nombre} por esta asignación.`}
        </Confirm>
      )}
    </AdminLayout>
  );
}

export function PerfilAdmin() {
  const account = useOutletContext<{ nombre: string; email: string }>();
  return (
    <AdminLayout>
      <PageTitle title="Perfil" />
      <section className="panel max-w-2xl">
        <h2>{account.nombre}</h2>
        <p className="quiet mt-2">{account.email}</p>
        <span className="pill mt-3">Administración</span>
      </section>
    </AdminLayout>
  );
}
