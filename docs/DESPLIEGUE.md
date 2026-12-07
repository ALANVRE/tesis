# Propuesta de despliegue institucional

El entorno verificado es de desarrollo privado en Codex Cloud. Esta propuesta define una arquitectura candidata; quedan por designar el operador institucional, los servidores, el dominio, el sitio de recuperación y las condiciones de tratamiento de datos.

## Arquitectura candidata

```mermaid
flowchart LR
  U["Estudiantes y personal autorizado"] -->|"HTTPS 443"| P["Proxy inverso y TLS"]
  P -->|"HTML, CSS y JavaScript"| F["Frontend compilado"]
  P -->|"API REST /api"| N["NestJS compilado en red privada"]
  N -->|"SQL autenticado"| D["PostgreSQL en red privada"]
  D --> B["Respaldo cifrado fuera del servidor"]
  P --> M["Métricas y alertas restringidas"]
  N --> M
  D --> M
```

- **Entrada.** Servidor Linux mantenido, DNS administrado por la institución, Nginx o equivalente con certificado TLS válido y renovación verificada. Redirección HTTP a HTTPS o cierre de HTTP según el método de emisión. Permitir 443 para la audiencia autorizada y limitar administración de infraestructura a VPN o bastión. PostgreSQL y la API interna permanecen fuera del perímetro público.
- **Frontend.** Compilar con `VITE_API_URL=/api npm --prefix frontend run build` y publicar los archivos de `frontend/dist`. Servir rutas de React con fallback a `index.html`, después de separar `/api/`. El contenido de `dist` no debe contener secretos. Vite se utiliza para desarrollo.
- **API.** Construir NestJS desde el SHA aprobado, ejecutar `node dist/main.js` desde el directorio del backend con `NODE_ENV=production` bajo un usuario de servicio o un contenedor sin privilegios. Fijar `HOST` a la IP privada de escucha de NestJS según la topología aprobada. Si se omite, se conserva la escucha predeterminada; mantenga el confinamiento mediante la red de contenedores o el gestor de servicios y firewall. El proxy conserva el prefijo `/api`, configura límites y tiempos y nunca registra cabeceras de autorización ni cuerpos. Mantener `Cache-Control: no-store` de API y validar las políticas de seguridad del navegador con las funciones de exportación.
- **PostgreSQL.** Preferir servicio separado o instancia privada administrada. Bloquear el acceso directo desde Internet, restringir por reglas de red y usar TLS donde la conexión cruce redes no confiables. El código actual no configura explícitamente TLS de PostgreSQL; hay que validar el soporte de conexión TLS o el transporte privado aprobado antes del piloto. Separar la identidad de migración de la identidad de aplicación y verificar permisos mínimos con control de esquema, arranque, lectura y escrituras autorizadas. `synchronize` y `migrationsRun` quedan deshabilitados.
- **Identidad y secretos.** Usar secretos administrados fuera de Git, credenciales distintas por entorno, política de expiración y procedimiento de rotación de JWT. Usar frontend y API en un mismo origen. Si se separan, configurar CORS con el conjunto exacto de orígenes aprobados y verificar el comportamiento en navegador. Controlar quién puede obtener cuentas administrativas y exportar datos con las capacidades vigentes. Definir revocación, respuesta a cuentas comprometidas y requisitos de MFA con la institución. El SSO institucional sigue pendiente.
- **Observabilidad.** Restringir logs y métricas al operador. Medir búsquedas lentas, 4xx/5xx, latencias, CPU, RSS, conexiones y esperas, espacio, expiración TLS y antigüedad del respaldo. Monitorear la API con el 401 esperado de una URL protegida y la página estática con HTTP 200. Tratar cualquier alerta con identificación de incidente y acceso auditado, sin conservar datos psicométricos en observabilidad.
- **Continuidad.** Mantener respaldos cifrados externos con custodia separada de claves, copia independiente del servidor, pruebas de restauración y retención aprobada. Validar RPO y RTO con responsables. Aplicar actualizaciones de sistema e imágenes mediante cambios versionados y ventanas pactadas.

## Orden de una futura puesta en servicio

1. Obtener aprobación técnica, psicométrica, de privacidad y de infraestructura conforme a la [lista de verificación](CHECKLIST_PRODUCCION.md). Definir responsables y criterios de reversión.
2. Preparar y probar en preproducción los artefactos, secretos, roles de base, red, DNS y TLS. Probar una restauración y aprobar el punto de recuperación.
3. Identificar el destino y ejecutar el prechequeo oficial en modo lectura. Si hay migraciones pendientes, suspender escrituras y ejecutar el migrador en una ventana autorizada, con respaldo verificado. Confirmar historial, integridad, secuencias y restricciones.
4. Iniciar API y publicar los archivos estáticos de la misma revisión. Verificar certificado, 200 del frontend, 401 anónimo, autenticación autorizada, carga de cuestionarios y permisos usando el conjunto de datos apropiado. Supervisar métricas antes de abrir el acceso previsto.
5. Ante un fallo, retirar el tráfico o detener solo la nueva versión. Validar compatibilidad del esquema antes de regresar a artefactos anteriores. Una restauración se prueba en destino alternativo y requiere aprobación humana antes de sustituir una base activa.

## Dimensionamiento preliminar

Puntos de partida orientativos para reservar recursos y diseñar ensayos, sujetos a medición con E/S, red y perfiles representativos. Los tamaños de disco incluyen margen de operación, pero el almacenamiento de copias externas se calcula por separado.

| Entorno | CPU inicial | Memoria inicial | Disco operativo inicial | Carga a caracterizar |
| --- | --- | --- | --- | --- |
| Desarrollo | 2–4 vCPU | 4–8 GiB | 30–50 GiB SSD | Edición y navegación individual, compilación y una base local. |
| Pruebas | 4 vCPU | 8–16 GiB | 50–100 GiB SSD | Suites desechables y medición controlada con 10, 25 y 50 usuarios virtuales. Separar corridas si hay saturación. |
| Piloto | 2–4 vCPU aplicación, 2–4 vCPU base | 4–8 GiB aplicación, 8–16 GiB base | 100 GiB iniciales para datos, más destino separado de respaldo | Cohortes pequeñas y picos de inicio o envío sincronizado. Medir concurrencia, no asumirla. |
| Producción | 4–8 vCPU aplicación, 4–8 vCPU base | 8–16 GiB aplicación, 16–32 GiB base | 200 GiB iniciales para datos, ajustables según crecimiento y restauración | Tamaño y calendario de cohortes, exportación, publicación, simultaneidad, disponibilidad y recuperación. |

Fase 6 midió en Linux x86-64 con cuota de 4 CPU y 32 GiB para el entorno, PostgreSQL 17.12 desechable con almacenamiento temporal y fixtures de 5.000 estudiantes y 50.000 resultados mínimos. En la comparación final a 50 usuarios virtuales, el p95 del dashboard autenticado pasó de 351,5 a 119,3 ms y el de resultados sin filtro de 643,5 a 148,5 ms. Se observó saturación cercana a la cuota y un pool de hasta 10 conexiones. Latencia de red, retención, escritura sostenida, exportación en picos y resultados de mayor tamaño no quedaron cubiertos por esas cifras. [Mediciones de referencia](../backend/RENDIMIENTO.md)

Para dimensionar, obtener matrícula activa por periodo, frecuencia de evaluaciones y publicaciones, picos de concurrencia y tasa de solicitudes de inicio/envío, tamaños medios y p95 de catálogos y resultados, duración de retención, crecimiento de índices, WAL y necesidades de réplicas, tamaño y frecuencia de copias, pérdida de datos admisible y tiempo máximo de recuperación. Calcular capacidad usando el tamaño medido por tabla e índice por cohorte, sumar WAL, espacio transitorio y margen operativo, y medir el tiempo de restauración con copia externa. Aprobar objetivos de latencia, errores y recuperación antes de ensayar una carga representativa.

[Índice del proyecto](../README.md)
