# Arquitectura del sistema

El sistema de tesis para la ULEAM permite administrar cuestionarios, asignarlos a estudiantes o grupos y registrar evaluaciones de orientación vocacional CHASIDE y de salud general GHQ-28. Abarca administración, presentación de ítems, puntuación, trazabilidad y consulta administrativa. Las decisiones psicométricas e institucionales se describen en [Limitaciones y pendientes](LIMITACIONES_Y_PENDIENTES.md).

## 1. Vista general

```mermaid
flowchart LR
  A[Administrador] --> WEB[Aplicación web React]
  E[Estudiante] --> WEB
  WEB -->|HTTP y JSON| API[API REST NestJS]
  API -->|TypeORM y SQL parametrizado| PG[(PostgreSQL)]
```

## 2. Componentes y capas

React, React Router, Axios y Vite componen el cliente. `PrivateRoute` comprueba identidad y rol. `TestProvider` gestiona el catálogo e inicio y finalización de evaluaciones. Axios concentra el envío del JWT. Las pantallas administrativas y de evaluación se cargan de forma diferida. La página de resultados exporta la página visible y permite imprimir el detalle desde el navegador.

NestJS separa controladores y DTO de los servicios de autenticación, grupos, preguntas, cuestionarios y resultados. TypeORM administra entidades y transacciones. Algunas lecturas usan SQL parametrizado, como el resumen, la disponibilidad y las asignaciones paginadas. El motor valida catálogos y calcula puntuaciones mediante funciones sin acceso directo a la base.

```mermaid
flowchart TB
  P[Páginas React] --> R[PrivateRoute y TestProvider]
  R --> AX[Cliente Axios]
  AX --> C[Controladores y DTO]
  G[Guards JWT y roles] --> C
  C --> A[Autenticación y directorio]
  C --> Q[Cuestionarios y publicaciones]
  C --> M[Grupos y asignaciones]
  C --> T[Preguntas]
  C --> I[Intentos y resultados]
  C --> D[Resumen administrativo]
  I --> E[Motor CHASIDE y GHQ-28]
  Q --> E
  A --> DB[Repositorios y EntityManager]
  Q --> DB
  M --> DB
  T --> DB
  I --> DB
  D --> DB
```

## 3. Comunicación y errores

La API usa `/api`. CORS permite los orígenes configurados y expone las cabeceras de versión. La validación transforma DTO y rechaza campos ajenos. El filtro conserva el estado HTTP, devuelve los mensajes como arreglo y sanitiza errores internos. La API aplica `Cache-Control: no-store`. El cliente cancela consultas obsoletas y limpia la sesión ante un 401 del token vigente.

El directorio pagina en servidor por nombre e ID, las asignaciones usan un cursor por ID y Resultados pagina por desplazamiento con orden cronológico descendente e ID como desempate. La disponibilidad usa una comprobación de existencia de asignación. PostgreSQL cuenta con índices parciales de destinatarios y cronológicos de resultados.

```mermaid
sequenceDiagram
  participant F as React y Axios
  participant N as NestJS
  participant O as TypeORM
  participant P as PostgreSQL
  F->>N: Solicitud con Bearer cuando corresponde
  N->>N: Guards, rol y validación de DTO
  N->>O: Consulta o transacción
  O->>P: SQL parametrizado
  P-->>O: Datos o error
  O-->>N: Resultado
  N-->>F: JSON o error HTTP normalizado
```

## 4. Autenticación y sesión

El login compara credenciales con bcrypt y firma un JWT HS256 con identificador y vencimiento. La estrategia consulta al usuario y su rol en cada petición protegida. El token queda en `sessionStorage`. El cliente lo retira al salir o vencer. El cierre local carece de revocación en el servidor y no hay token de renovación. SSO permanece deshabilitado.

```mermaid
sequenceDiagram
  participant F as Login React
  participant A as AuthController y AuthService
  participant P as PostgreSQL
  F->>A: POST /api/auth/login
  A->>P: Buscar usuario por correo
  A->>A: Validar credenciales con bcrypt
  alt Credenciales válidas
    A->>A: Firmar JWT
    A-->>F: JWT e identidad
    F->>F: Guardar JWT en sessionStorage
    F->>A: GET /api/auth/me con Bearer
    A->>P: Resolver usuario y rol actuales
    A-->>F: Identidad verificada
  else Credenciales inválidas
    A-->>F: HTTP 401
  end
```

## 5. Inicio de evaluación

```mermaid
sequenceDiagram
  participant F as Vista del estudiante
  participant T as TestsController
  participant I as EvaluationAttemptsService
  participant P as PostgreSQL
  F->>T: GET /api/tests/:id/preguntas
  T->>P: Verificar acceso y cargar catálogo vigente
  T-->>F: Preguntas y cabeceras de versión
  F->>I: POST /api/resultados/intentos con versiones
  I->>P: Abrir transacción y comprobar acceso
  I->>I: Validar catálogo y comparar versiones
  I->>P: Registrar instantánea si falta y nuevo UUID
  P-->>I: Confirmar transacción
  I-->>F: Estado abierto e identificador
```

## 6. Finalización e idempotencia

```mermaid
sequenceDiagram
  participant F as Estudiante
  participant I as EvaluationAttemptsService
  participant M as Motor de evaluación
  participant P as PostgreSQL
  F->>I: POST /api/resultados con intento y respuestas
  I->>P: Abrir transacción y bloquear intento propio
  I->>P: Buscar resultado del intento
  alt Resultado existente
    I->>I: Comparar respuestas
    I-->>F: HTTP 201 con mismo ID o HTTP 409
  else Primera entrega
    I->>P: Verificar acceso vigente y leer instantánea
    I->>M: Validar respuestas y puntuar
    I->>P: Insertar resultado único y confirmar
    I-->>F: HTTP 201 con ID
  end
```

## 7. Publicación

```mermaid
sequenceDiagram
  participant A as Editor administrativo
  participant R as QuestionnaireRevisionsService
  participant P as PostgreSQL
  A->>R: POST borrador
  R->>P: Recuperar o crear borrador bajo bloqueo
  A->>R: PUT borrador con revisión y contenido
  R->>P: Validar y guardar nueva revisión
  A->>R: POST publicar con revisión actual
  R->>P: Bloquear cuestionario y comprobar borrador
  R->>R: Validar cambios y catálogo
  R->>P: Registrar línea base si falta y nueva publicación
  R->>P: Actualizar versión vigente y consumir borrador
  P-->>R: Confirmar transacción
  R-->>A: Vista de edición e historial
```

## 8. Eliminación de grupos

```mermaid
sequenceDiagram
  participant A as Administrador
  participant G as GruposService
  participant P as PostgreSQL
  A->>G: DELETE /api/grupos/:id
  G->>P: Iniciar transacción y bloquear grupo por ID
  alt Grupo encontrado
    G->>P: Desvincular usuarios con el mismo EntityManager
    G->>P: Eliminar grupo y aplicar cascada de asignaciones
    alt Borrado confirmado
      P-->>G: Commit
      G-->>A: HTTP 200
    else Falla una escritura
      P-->>G: Rollback
      G-->>A: HTTP 500 genérico
    end
  else Grupo ausente
    G-->>A: HTTP 404
  end
```

El backend inicia solo si PostgreSQL cumple el esquema esperado. Las migraciones son explícitas y la sincronización automática está desactivada. [Modelo PostgreSQL](BASE_DE_DATOS.md) · [API](API.md) · [Manual técnico](MANUAL_TECNICO.md)
