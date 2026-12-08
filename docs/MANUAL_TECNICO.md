# Manual técnico

## Entorno y dependencias

Referencia reproducida con Node.js **24.22.3**, npm **11.19.1** y PostgreSQL **17.12**. Docker es necesario para las pruebas de integración que aprovisionan sus bases. Las versiones exactas resueltas incluyen NestJS 11.1.19, TypeScript 5.9.3, TypeORM 0.3.28, pg 8.20.0, bcrypt 6.0.0 y Jest 30.3.0 en backend; React 19.2.5, React Router 7.14.2, TypeScript 6.0.3, Vite 8.0.10, Tailwind CSS 4.2.4 y Axios 1.15.2 en frontend. Los archivos lock son la referencia de instalación.

| Ruta | Responsabilidad |
| --- | --- |
| `backend/src/auth` | Sesión JWT, roles, configuración y directorio de estudiantes. |
| `backend/src/grupos`, `backend/src/preguntas` | Administración de grupos, asignaciones e ítems. |
| `backend/src/tests` | Cuestionarios, disponibilidad, borradores, publicaciones y resumen. |
| `backend/src/resultados` | Motor, catálogos semilla, intentos y resultados. |
| `backend/src/database` | Contratos de esquema, prechequeo, migraciones y guardas de arranque. |
| `backend/src/common`, `backend/test` | Manejo transversal de errores y pruebas de integración. |
| `frontend/src` | Páginas, componentes, rutas, contexto, estilos, tipos y cliente de API. |
| `docs` | Referencia técnica vigente. |

En backend se usan DTO con decoradores, guards globales, servicios y repositorios. Las operaciones con escrituras vinculadas deben compartir el mismo gestor transaccional. Mantener las reglas de ESLint y Prettier del repositorio y ubicar pruebas unitarias junto al código, con casos de integración en `backend/test`. En frontend, mantener los contratos en los tipos del dominio, cancelar solicitudes al desmontar y dejar la autorización efectiva en backend.

## Variables de entorno

| Variable | Uso |
| --- | --- |
| `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Obligatorias para backend y migrador. |
| `DB_PORT` | Puerto de PostgreSQL, por defecto 5432. |
| `JWT_SECRET` | Obligatoria en backend. Mínimo 32 bytes y sin espacios exteriores. |
| `JWT_EXPIRES_IN` | Una hora por defecto. Admite segundos o sufijo `s`, `m`, `h`, entre 60 segundos y 24 horas. |
| `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD` | Opcionales y temporales, en pareja, para el primer administrador. Correo válido de hasta 150 caracteres y contraseña válida de al menos 16 caracteres tras recortar extremos y máximo 72 bytes. |
| `HOST` | IP literal opcional, IPv4 o IPv6. Use `127.0.0.1` en Codex Cloud. Al omitirla se conserva la escucha predeterminada. Una cadena vacía o un nombre DNS falla al arrancar. |
| `PORT`, `CORS_ORIGIN` | Backend 3000 por defecto. Orígenes separados por comas, por defecto `http://localhost:5173`. |
| `VITE_API_URL` | URL pública de la API con `/api`; por defecto `http://localhost:3000/api`. |

`ConfigModule` lee el entorno y admite el archivo local del backend según su configuración. El migrador lee directamente `process.env`; exportar las variables antes de llamarlo. Los archivos `.env.example` sirven de referencia. Mantener secretos en un gestor institucional o en variables privadas, sin colocarlos en Git ni en variables `VITE_*`.

## Instalación y operación

Use el [manual de instalación](INSTALACION.md) para el primer arranque, las bases existentes y la recuperación. La [propuesta de configuración de Codex Cloud](CONFIGURACION_CODEX_CLOUD.md) contiene los bloques completos de preparación y arranque privado. Para planear una entrega institucional, consulte la [propuesta de despliegue](DESPLIEGUE.md) y su [lista de verificación](CHECKLIST_PRODUCCION.md).

## Ejemplo histórico sobre una base sintética local

Instalar desde la raíz del repositorio:

```bash
npm --prefix backend ci
npm --prefix frontend ci
```

En Bash, estas instrucciones crean una instancia nueva de uso local. Usar un nombre y un puerto libres. El programa genera credenciales efímeras en la sesión y no las imprime.

```bash
set -euo pipefail
export DB_HOST=127.0.0.1 DB_PORT=55480 DB_USER=tesis_local DB_NAME=tesis_local
export DB_PASSWORD="$(openssl rand -hex 24)" JWT_SECRET="$(openssl rand -hex 32)"
export CORS_ORIGIN=http://127.0.0.1:5173
POSTGRES_PASSWORD="$DB_PASSWORD" docker run --rm -d --name tesis-doc-ejemplo \
  -p 127.0.0.1:55480:5432 -e POSTGRES_PASSWORD \
  -e POSTGRES_USER="$DB_USER" -e POSTGRES_DB="$DB_NAME" \
  postgres@sha256:1eff563f6c868b9b433566e9f3cf6e5c79fbd3b95bf70ec7277d376cdbfc50d7
for intento in {1..30}; do
  docker exec tesis-doc-ejemplo pg_isready -q -h 127.0.0.1 && break
  test "$intento" -lt 30
  sleep 1
done
cd backend
npm run build
node dist/database/migrate.js --check
# Solo sobre la base desechable recién creada.
node dist/database/migrate.js
node dist/database/migrate.js --check
export INITIAL_ADMIN_EMAIL=admin@example.test
read -rs -p 'Contraseña local de prueba: ' INITIAL_ADMIN_PASSWORD
printf '\n'
export INITIAL_ADMIN_PASSWORD
HOST=127.0.0.1 npm run start:prod
```

Al validar el primer login, reiniciar el backend con las dos variables de aprovisionamiento retiradas. No se generan estudiantes automáticamente. En otra terminal, desde la raíz, arrancar el cliente:

```bash
cd frontend
VITE_API_URL=http://127.0.0.1:3000/api npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Abrir `http://127.0.0.1:5173`. El ejemplo fija la escucha del backend en loopback. Ejecutar el ejemplo en una máquina o espacio de red privado, sin publicar su API. Al terminar, detener el backend y el frontend y ejecutar `docker stop tesis-doc-ejemplo` para retirar el contenedor desechable creado por el ejemplo.

## Pruebas, cobertura y compilación

Desde la raíz, ejecutar:

```bash
(cd backend && npm test -- --runInBand)
(cd backend && npm run test:e2e -- --runInBand)
(cd backend && npm run test:cov -- --runInBand --coverageDirectory=/tmp/tesis-unit)
(cd backend && npm run test:e2e -- --rootDir . --runInBand --coverage \
  --collectCoverageFrom='src/**/*.ts' --coverageDirectory=/tmp/tesis-e2e)
(cd backend && ./node_modules/.bin/tsc --noEmit)
(cd backend && ./node_modules/.bin/eslint '{src,apps,libs,test}/**/*.ts')
(cd frontend && npm run lint)
npm --prefix backend run build
npm --prefix frontend run build
git diff --check
```

El script habitual `npm run lint` del backend aplica correcciones. La invocación directa de ESLint indicada arriba es de solo comprobación. La línea base aprobada pasó 114 pruebas unitarias y 57 de integración. Para comparar cobertura, mantener los mismos 67 archivos de producción. La integrada fue 82,52 % de líneas sobre esos archivos y 53,89 % con el patrón histórico, que incluye archivos de prueba unitaria. La unitaria fue 57,25 %. Véase [Calidad del código](../backend/CALIDAD_CODIGO.md).

## Migraciones y diagnóstico

- `node dist/database/migrate.js --check` únicamente inspecciona la estructura y el historial, y puede devolver éxito con migraciones pendientes. Leer el mensaje. El arranque exige «Esquema compatible. Sin migraciones pendientes.». `synchronize` y `migrationsRun` están deshabilitados.
- Ejecutar el migrador en modo escritura solo en una base desechable o con autorización explícita. En una ventana de mantenimiento, registrar inventario, respaldar, restaurar para comprobar integridad y revisar el estado de escrituras antes de proceder. El migrador usa bloqueo asesor y transacción. La recuperación de una base persistente requiere decisión humana. El respaldo se guarda cifrado y en acceso restringido. [Procedimiento de migración y recuperación](../backend/BASE_DATOS_MIGRACIONES.md)
- Ante un fallo de arranque, comprobar destino, variables, PostgreSQL 17 e historial antes de volver a arrancar. Comparar `curl -i http://127.0.0.1:5173/` (200) y `curl -i http://127.0.0.1:3000/api/auth/me` (401 anónimo). Para problemas de CORS, revisar el origen literal y la API privada configurada. Un 401 suele indicar sesión inválida; un 403 puede indicar rol o falta de asignación; un 409 al iniciar o publicar requiere verificar la versión y recargar.
- Registrar errores y verificaciones sin tokens, respuestas, nombres de estudiantes ni cuerpos sensibles. Para pruebas de carga, mutaciones o restauraciones, usar PostgreSQL desechable y datos sintéticos.

[Arquitectura](ARQUITECTURA.md) · [Modelo de datos](BASE_DE_DATOS.md) · [API](API.md) · [Limitaciones](LIMITACIONES_Y_PENDIENTES.md)

## Seguridad, mantenimiento y continuidad

Usa la [matriz de acceso](SEGURIDAD_Y_PRIVACIDAD.md), el [plan de respaldo y recuperación](RESPALDO_Y_RECUPERACION.md), las [rutinas de mantenimiento](MANTENIMIENTO.md), el [procedimiento de incidentes](GESTION_INCIDENTES.md) y el [registro de riesgos](MATRIZ_RIESGOS.md). Para validar HOST sobre el backend compilado y PostgreSQL desechable, ejecuta `npm run test:e2e:host` desde `backend`. El perfil privado usa HOST nativo en loopback. Ejecuta diagnósticos sobre la base persistente solo en lectura y con el destino previamente verificado.
