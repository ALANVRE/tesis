# Fase 9.6. Validación de dependencias para la demostración privada

Auditoría del candidato local `funcionalidades-cuestionarios` sobre `7f554ebf32e13341642db23093558199bc570e81`. Se usaron Node.js 24.22.3, npm 11.19.1, los dos lockfiles y el registro de npm. Se ejecutaron `npm audit --json`, `npm audit --omit=dev --json` y `npm outdated --json` antes y después. Los resultados de npm cuentan paquetes con alertas y pueden incluir a varios paquetes que heredan el mismo aviso. Las comparaciones de esta fase usan consultas de esta misma revisión.

| Proyecto y alcance | Antes total / altas / críticas | Después total / altas / críticas |
| --- | ---: | ---: |
| Backend, completo | 97 / 49 / 2 | 29 / 0 / 0 |
| Backend, producción | 17 / 13 / 0 | 3 / 0 / 0 |
| Frontend, completo | 36 / 19 / 11 | 10 / 0 / 0 |
| Frontend, producción | 10 / 10 / 0 | 0 / 0 / 0 |

El inventario de auditoría incorpora una fila por aplicación y aviso independiente, con alcance, versiones, rango afectado, primera versión corregida publicada, fuente y evaluación. Una tabla distinta conserva las metavulnerabilidades. El listado exacto de las versiones que cambiaron se genera comparando los dos lockfiles con el SHA base. Estas evidencias de trabajo se conservan fuera del repositorio.

## Cambios directos de versión

| Proyecto | Paquete | Anterior | Candidato |
| --- | --- | --- | --- |
| Backend | `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `@nestjs/testing` | 11.1.19 | 11.2.12 |
| Backend | `@nestjs/typeorm` | 11.0.1 | 11.0.3 |
| Backend | `@nestjs/cli` | 11.0.21 | 11.0.24 |
| Backend | `typeorm` | 0.3.28 | 0.3.31 |
| Backend | `axios` | 1.17.0 | 1.22.0 |
| Frontend | `axios` | 1.15.2 | 1.22.0 |
| Frontend | `react-router-dom` | 7.14.2 | 7.18.7 |
| Frontend | `postcss` | 8.5.10 | 8.5.35 |
| Frontend | `vite` | 8.0.10 | 8.4.2 |

Las actualizaciones transitivas conservan las series compatibles. El backend fija `cross-spawn` 7.1.2 y limita el override de `brace-expansion` 1.1.22 a `minimatch@3`. El override existente de `proxy-addr` se conserva. Se mantuvo `@tailwindcss/postcss` 4.2.4 y se actualizó `source-map-js` dentro de su rango. Se verificó la instalación desde cero con `npm ci`, sin ejecutar reparaciones forzadas.

## Aplicabilidad prioritaria

| Familia | Aplicabilidad y disposición |
| --- | --- |
| Axios | Cliente directo del frontend para JSON con destino configurado y parte del árbol backend. Se actualizó en ambos y se repitió la autenticación y el guardado. El alcance de los avisos varía según adaptador HTTP y uso de multipart, redirecciones, proxy y opciones del cliente. [Avisos oficiales de Axios](https://github.com/axios/axios/security/advisories) |
| Router | El frontend usa historial de navegador y rutas de cliente. Los avisos que requieren SSR tienen un alcance distinto al de este despliegue estático. La rama 7 se actualizó y se probó la protección del historial. [Avisos oficiales de React Router](https://github.com/remix-run/react-router/security/advisories) |
| Express, body-parser, qs y Multer | El servidor procesa JSON y consultas después de verificar la llave de demostración. El proyecto carece de controladores multipart; la dependencia forma parte de Nest. `body-parser` 2.4.0 supera la corrección 2.3.0 del aviso sobre límites inválidos. La pasarela mantiene su límite propio de 100 KiB. [GHSA-v422-hmwv-36x6](https://github.com/advisories/GHSA-v422-hmwv-36x6) |
| cross-spawn | Los avisos relevantes de 2026 describen condiciones de ejecución de comandos en Windows. Importan también para la estación de desarrollo. La versión 7.1.2 supera las correcciones oficiales 7.1.0 y 7.1.1. [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) · [GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f) |
| Handlebars | Se usa en herramientas de construcción y pruebas. El sistema carece de una ruta que ejecute plantillas recibidas de visitantes. El lockfile pasó a 4.7.10, primera corrección del aviso sobre incorporación de plantillas precompiladas. [GHSA-xw65-4hp5-5hc7](https://github.com/advisories/GHSA-xw65-4hp5-5hc7) |
| Vite, PostCSS y source-map-js | Riesgos de servidor de desarrollo y cadena de compilación. Vercel ejecuta el artefacto privado y sirve los recursos compilados; Vite de desarrollo se usó solo en loopback. El build debe recibir código y configuración de repositorios revisados. [Avisos oficiales de Vite](https://github.com/vitejs/vite/security/advisories) · [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) |
| JWT, PostgreSQL y pasarela | Se conservan JWT/RBAC, admisión previa a la API, origen exacto y TLS verify-full. npm reportó cero altas o críticas del árbol de producción posterior. Este resultado se limita al inventario de npm y al código probado. |

## Riesgos residuales

El backend reporta `glob`, `minimatch` y la metavulnerabilidad correspondiente en `typeorm`, todos moderados en producción. Los avisos requieren patrones, rutas o comportamientos de recorrido de archivos. El backend registra las migraciones como clases explícitas y la API no expone entradas para esos recorridos. No se fuerza la sustitución de la rama de Glob que requiere TypeORM. Mantener rutas de trabajo controladas y reevaluar una publicación compatible de TypeORM o una actualización mayor con autorización. [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) · [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) · [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) · [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4)

El inventario completo conserva avisos de compilación y pruebas. Ejecutar esas herramientas con código, rutas, configuración y mapas de fuente confiables. La revisión no certifica la seguridad de los proveedores ni autoriza procesar datos reales. Antes de promover la demostración, repetir la auditoría en el SHA que se apruebe y validar nuevamente las consolas.
