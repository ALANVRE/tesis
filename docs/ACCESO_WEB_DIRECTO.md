# Fase 11. Acceso web directo

El dominio canónico abre **Iniciar sesión** para usuarios con una cuenta existente. La interfaz inicial carece de datos privados. JWT, los roles y la propiedad de las evaluaciones siguen controlados por NestJS. El cierre de sesión de la aplicación limpia el JWT del navegador y vuelve a la pantalla de acceso. Un token previamente emitido sigue sujeto a su plazo de expiración. Las rutas de registro público y SSO permanecen deshabilitadas.

## Pasarela y límites

Vercel sirve el HTML de la aplicación desde la función y reenvía las solicitudes API al origen HTTPS configurado. La función exige el hostname canónico y el origen exacto en las escrituras. Para cada solicitud API, toma la IP de la cabecera de plataforma `X-Vercel-Forwarded-For`. Sustituye cualquier `X-Demo-Client-Ip` del navegador por un valor validado, que envía a Render junto con la llave privada. La API rechaza solicitudes sin llave, IP válida u origen exacto. El límite de cuerpo en la pasarela sigue en 100 KiB.

| Alcance | Por IP | Global | Ventana |
| --- | ---: | ---: | --- |
| Solicitudes API | 240 | 1.800 | 60 s |
| Intentos de login | 10 | 60 | 60 s |

Los límites viven en memoria de cada proceso NestJS. Una red compartida consume el mismo cupo y un reinicio vacía los contadores. La defensa se apoya en el procesamiento de la IP por Vercel. En la aceptación alojada, verificar que la plataforma sobrescribe la cabecera y que no se introduce un proxy adicional que oculte el origen de las peticiones. [Cabeceras de Vercel](https://vercel.com/docs/headers/request-headers)

## Actualización coordinada

1. Una vez autorizado el despliegue, preparar ambos servicios desde el mismo SHA. Mantener el mantenimiento durante el cambio de versión. La pasarela y el backend anteriores esperan un alias y los nuevos esperan una IP, por lo que el tráfico debe pasar a la pareja compatible.
2. En Render, conservar `DEMO_MODE=1`, `DEMO_GATEWAY_KEY`, `CORS_ORIGIN` igual al dominio canónico, `DB_SSL_MODE=verify-full`, `JWT_SECRET`, `HOST`, `PORT` y las credenciales existentes. Mantener `EVALUATION_WORKFLOW=1` si está activa la Fase 10. Usar la raíz `backend`, `npm ci --include=dev && npm run build` y el arranque habitual de NestJS con prechequeo. El candidato parte del contrato de cinco migraciones de la Fase 10.
3. En Vercel, conservar la raíz `frontend`, el dominio canónico, `DEMO_GATEWAY_KEY`, `DEMO_VERCEL_ORIGIN`, `DEMO_RENDER_ORIGIN` y las variables de sistema que incluyen `VERCEL_ENV`. Mantener `VITE_EVALUATION_WORKFLOW=1` para una compilación con Fase 10 activa. La compilación del repositorio fija la API en `/api/demo`. Las variables de invitación `DEMO_VIEWERS_JSON` y `DEMO_SESSION_SECRET` dejan de utilizarse. Retirarlas tras confirmar la aceptación si ya se descartó el retorno a la versión con invitaciones.
4. Antes de retirar el mantenimiento, comprobar que el despliegue Production abre el login, que una solicitud sin JWT recibe 401 en la API y que acceder directamente a Render recibe 403. Comprobar login válido e inválido, ambos roles, cierre de sesión, envío de cuestionarios, reanudación y seguimiento con datos sintéticos. Confirmar que Preview carece de secretos de Production.
5. Si falla la aceptación, mantener el bloqueo y volver a la pareja anterior de Vercel y Render que comparte el mismo esquema PostgreSQL. Si la pareja anterior utiliza invitaciones, debe conservar sus variables durante la ventana de retorno.
