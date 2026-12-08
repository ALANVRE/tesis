# Autenticación y permisos

> **Nota de vigencia.** La matriz refleja sus fases de elaboración. La [API vigente](../docs/API.md) incluye las rutas de ediciones y gestión. Para arranque y variables actuales, consultar el [manual técnico](../docs/MANUAL_TECNICO.md).

Las rutas de esta tabla tienen el prefijo `/api`. Las rutas protegidas devuelven 401 sin un JWT válido y 403 si el usuario autenticado carece del permiso. Para estudiantes, «asignado» significa que el cuestionario está activo y tiene una asignación directa o al grupo registrado en el servidor. Si no hay asignaciones, la lista del estudiante está vacía.

| Endpoint | Anónimo | Admin | Estudiante |
| --- | --- | --- | --- |
| `POST /auth/login` | Credenciales válidas | Sí | Sí |
| `POST /auth/sso` | Deshabilitado (503) | 503 | 503 |
| `GET /`, `GET /auth/me` | 401 | Sí | Sí |
| `GET /auth/students/page`, `PATCH /auth/students/:id/grupo` | 401 | Sí | 403 |
| `GET /tests`, `POST /tests`, `PATCH /tests/:id`, `PATCH /tests/:id/toggle`, `DELETE /tests/:id` | 401 | Sí | 403 |
| `GET /tests/available` | 401 | 403 | Solo asignados |
| `GET /tests/:id`, `GET /tests/:id/preguntas` | 401 | Sí | Solo asignados |
| `GET /preguntas?testId=…`, `GET /preguntas/:id` | 401 | Sí | 403 |
| `POST /preguntas`, `PATCH /preguntas/:id`, `DELETE /preguntas/:id`, `DELETE /preguntas/test/:testId`, `POST /preguntas/:id/move-up`, `POST /preguntas/:id/move-down` | 401 | Sí | 403 |
| `POST /preguntas/bulk` | 401 | Retirado (410) | 403 |
| `GET /grupos`, `POST /grupos`, `GET /grupos/:id`, `PATCH /grupos/:id`, `DELETE /grupos/:id`, `GET /grupos/:id/students`, `GET /grupos/:id/tests` | 401 | Sí | 403 |
| `POST /grupos/assignments`, `GET /grupos/assignments/:testId`, `DELETE /grupos/assignments/:assignmentId`, `DELETE /grupos/assignments/test/:testId` | 401 | Sí | 403 |
| `GET /resultados` | 401 | Sí | 403 |
| `POST /resultados/intentos` | 401 | 403 | Solo evaluación activa y asignada |
| `GET /resultados/intentos/:id` | 401 | 403 | Solo su propio intento |
| `POST /resultados` | 401 | 403 | Solo su intento. Una entrega nueva requiere asignación activa |

No hay un endpoint de cambio de roles. La autorización usa el rol actual de la cuenta en PostgreSQL. Los resultados guardan el nombre que tenía la cuenta al enviar la evaluación. Los registros anteriores al sistema de intentos carecen de un propietario verificable y se mantienen en el listado administrativo. Los resultados nuevos se vinculan a su propietario por el intento. El estudiante solo puede consultar el estado de sus intentos por ID. [Integridad y migraciones](INTEGRIDAD_RESULTADOS.md)

## Configuración y puesta en marcha

- Proporciona `DB_HOST`, `DB_USER`, `DB_PASSWORD` y `DB_NAME`. `DB_PORT` tiene como valor por defecto 5432.
- Proporciona un `JWT_SECRET` aleatorio de al menos 32 bytes. Genera uno nuevo para el despliegue y guárdalo en el gestor de secretos. Los tokens previos carecen del nuevo emisor y audiencia, por lo que se debe volver a iniciar sesión.
- `JWT_EXPIRES_IN` es opcional y admite segundos numéricos o un sufijo `s`, `m` o `h`, entre 60 segundos y 24 horas. El valor predeterminado es una hora.
- Para crear el primer administrador, inyecta temporalmente `INITIAL_ADMIN_EMAIL` y `INITIAL_ADMIN_PASSWORD` con una contraseña aleatoria de al menos 16 caracteres y como máximo 72 bytes. Arranca el backend, verifica el acceso y retira ambas variables. El arranque preserva a los administradores existentes y falla si el correo de inicialización ya pertenece a otra cuenta en una base sin administrador. Coordina la inicialización desde una sola instancia.
- Las cuentas sembradas históricamente quedan en la base. Las contraseñas de seed y SSO retiradas se rechazan en el inicio de sesión. Si la base ya tiene administradores o estudiantes que las usaban, el operador autorizado debe restablecer sus contraseñas mediante su proceso de aprovisionamiento antes de desplegar. El sistema no crea usuarios de prueba automáticamente.
- `CORS_ORIGIN` admite orígenes separados por comas. `PORT` controla el puerto del backend. Usa HTTPS en el despliegue. En el frontend, `VITE_API_URL` es una dirección pública, no un almacén de secretos.
- `frontend/.env` está versionado y define la URL pública de la API. Mantén cualquier secreto fuera de esa configuración. Trata las credenciales históricas hardcodeadas y cualquier secreto de despliegue que las reutilice como comprometidos. Revisa también PostgreSQL antes del despliegue.

## Desarrollo en Codex Cloud

El backend requiere un esquema migrado y se detiene antes de aceptar conexiones si detecta migraciones pendientes o incompatibilidad. Para bases nuevas o para una actualización autorizada, sigue el [prechequeo y procedimiento de migración y respaldo](BASE_DATOS_MIGRACIONES.md).

Carga el archivo privado de variables provisto por el operador desde Bash. El asistente de instalación
genera la contraseña de PostgreSQL y el secreto JWT local fuera del repositorio,
en archivos privados. Conserva el estado junto con su volumen. Para iniciar con
una base vacía, usa una instancia desechable independiente.

Si la base todavía carece de administrador, ejecuta el siguiente bloque desde
`backend/` en una terminal interactiva, partiendo de la raíz del checkout. Usa un correo de desarrollo
y una contraseña aleatoria de tu gestor de contraseñas, exclusiva de esta base.
El valor se lee sin eco y las variables de aprovisionamiento desaparecen al
terminar el subshell. Una base con administrador conserva sus cuentas y sus
contraseñas.

```bash
(
  cd backend
  source "${ARCHIVO_PRIVADO_DE_ENTORNO:?Indica la ruta al archivo autorizado}"
  npm run build
  read -r -p 'Correo del administrador de desarrollo: ' INITIAL_ADMIN_EMAIL
  read -r -s -p 'Contraseña de desarrollo: ' INITIAL_ADMIN_PASSWORD
  printf '\n'
  export INITIAL_ADMIN_EMAIL INITIAL_ADMIN_PASSWORD
  node <<'NODE'
const { NestFactory } = require('@nestjs/core');
async function provision() {
  const { AppModule } = require('./dist/app.module');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
    abortOnError: false,
  });
  await app.close();
  console.log('Inicialización completada. Verifica el acceso con la cuenta autorizada.');
}
provision().catch(() => {
  console.error('No se pudo inicializar. Revisa la configuración y la disponibilidad de PostgreSQL.');
  process.exitCode = 1;
});
NODE
)
```

Para arrancar el backend normalmente y evitar aprovisionamientos desde un
`.env` local, ejecuta `source "$ARCHIVO_PRIVADO_DE_ENTORNO" && INITIAL_ADMIN_EMAIL= INITIAL_ADMIN_PASSWORD= npm run start:dev` desde el mismo directorio.
Desde `frontend/` ejecuta `VITE_API_URL=http://localhost:3000/api npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`.

Comprueba que `GET /api/tests` devuelve 401 sin sesión. Inicia sesión con la
cuenta autorizada en el frontend. El panel debe cargar los cuestionarios con
`GET /api/tests` (200). En una comprobación directa con la API, envía las
credenciales a `POST /api/auth/login` y usa el JWT devuelto como Bearer solo en
memoria. Evita imprimir las credenciales o el token.

Desde el backend ejecuta `npm test -- --runInBand` y
`npm run test:e2e -- --runInBand`. Jest aprovisiona su propio PostgreSQL
desechable para la integración. Compila ambos componentes con `npm run build`
desde sus respectivos directorios. En producción usa PostgreSQL administrado,
HTTPS y credenciales gestionadas por el operador. Retira las variables
temporales del administrador del gestor de secretos al acabar el
aprovisionamiento de producción. Los archivos de estado de Codex son para
desarrollo.

## SSO institucional

El repositorio no documenta un proveedor institucional ni una configuración verificable de SSO. Para reabrir ese flujo se necesita la confirmación de la ULEAM sobre el proveedor y protocolo, emisores y metadatos confiables, registro del cliente y callbacks, material de verificación, reglas de vinculación por identificador estable y procedencia autorizada de roles y grupos. El correo y el grupo enviados por el navegador no son prueba de identidad.

## Comprobación manual

1. En dos terminales, arranca el backend y el frontend con `npm run start:dev` y `npm run dev` respectivamente. Usa una base de desarrollo aislada, las variables anteriores y cuentas aprovisionadas para ambos roles.
2. Con una sesión de administrador abre el panel, asigna una evaluación activa a un estudiante o a su grupo y comprueba el acceso a resultados.
3. Inicia sesión como estudiante. Comprueba que solo aparece la evaluación asignada, que se pueden enviar respuestas y que las rutas del panel redirigen al portal. Con el mismo rol, una solicitud API de administración o lectura de resultados debe dar 403.
4. Cierra sesión o deja caducar un token de prueba. Comprueba la vuelta al inicio y que los datos de evaluación ya no están en el navegador. El cierre es local, por lo que una copia del token anterior puede seguir siendo válida hasta que expire.
5. Ejecuta `npm run test:e2e -- --runInBand` en el backend. Docker crea y retira una base desechable para probar los códigos HTTP, el SSO deshabilitado y el envío de resultados.

Por privacidad, los borradores de respuestas se mantienen en memoria. Recargar la evaluación descarta las respuestas que todavía no se hayan enviado. La interfaz tampoco sustituye una respuesta 403 con cuestionarios descargados localmente.

## Inventario de cambios de la Fase 1

### Modificados

- `backend/.env.example`
- `backend/src/app.module.ts`
- `backend/src/auth/auth.controller.ts`
- `backend/src/auth/auth.module.ts`
- `backend/src/auth/auth.service.ts`
- `backend/src/auth/dto/login.dto.ts`
- `backend/src/auth/strategies/jwt.strategy.ts`
- `backend/src/common/filters/http-exception.filter.ts`
- `backend/src/grupos/grupos.controller.ts`
- `backend/src/main.ts`
- `backend/src/preguntas/preguntas.controller.ts`
- `backend/src/resultados/dto/create-resultado.dto.ts`
- `backend/src/resultados/resultados.controller.spec.ts`
- `backend/src/resultados/resultados.controller.ts`
- `backend/src/resultados/resultados.module.ts`
- `backend/src/resultados/resultados.service.ts`
- `backend/src/tests/tests.controller.spec.ts`
- `backend/src/tests/tests.controller.ts`
- `backend/src/tests/tests.module.ts`
- `backend/src/tests/tests.service.spec.ts`
- `backend/src/tests/tests.service.ts`
- `backend/test/app.e2e-spec.ts`
- `frontend/src/App.tsx`
- `frontend/src/components/AdminLayout.tsx`
- `frontend/src/components/StudentLayout.tsx`
- `frontend/src/context/TestContext.tsx`
- `frontend/src/pages/ActiveTest.tsx`
- `frontend/src/pages/Dashboard.tsx`
- `frontend/src/pages/Login.tsx`
- `frontend/src/pages/Resultados.tsx`
- `frontend/src/pages/TestView.tsx`
- `frontend/src/routes/PrivateRoute.tsx`
- `frontend/src/services/api.ts`
- `frontend/src/types/index.ts`

### Retirados

- `backend/src/auth/dto/sso.dto.ts`

### Creados

- `backend/SEGURIDAD.md`
- `backend/src/auth/auth.config.spec.ts`
- `backend/src/auth/auth.config.ts`
- `backend/src/auth/decorators/current-user.decorator.ts`
- `backend/src/auth/decorators/roles.decorator.ts`
- `backend/src/auth/dto/assign-group.dto.ts`
- `backend/src/auth/guards/roles.guard.ts`
- `frontend/src/services/session.ts`
