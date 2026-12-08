# Respaldo y recuperación

La referencia operativa es el candidato `dab2d59a3755d7f4e86e15e4223ea153a2a671c5`. La fase de activación verificó 140 registros, cuatro migraciones aplicadas y cero pendientes. La copia externa cifrada y su restauración independiente en Windows constan como confirmación del propietario. La documentación operativa conserva por separado los cotejos de la base e identidad y los ensayos aislados. Durante Fase 8.4 no se genera un respaldo real.

| Activo | Custodia y recuperación |
| --- | --- |
| Código | Git, SHA y lockfiles. Verificar el commit exacto, dependencias, compilados y control de acceso. |
| PostgreSQL | Dump cifrado en volumen de respaldos separado del volumen de datos y copia externa privada. Registrar alcance, versión y huella. |
| Configuración | Conservar textos de setup, arranque, política de red y enlaces a requisitos de secretos. El borrador sirve para revisión y la recuperación íntegra de la publicación anterior sigue sin probarse. |
| Credenciales | Gestor privado institucional y custodios autorizados. Contraseña de PostgreSQL, clave JWT, frase de cifrado y accesos administrativos se conservan separados de los archivos y de Git. El registro de identidad y el manifiesto tienen custodia privada. |

## Ciclo ensayado en fases anteriores

```mermaid
flowchart LR
    PG["PostgreSQL identificado"] --> D["Dump custom y cifrado AES-256"]
    D --> H["Huella SHA-256 y copia externa"]
    H --> I["Restauración aislada"]
    I --> V["Validación de datos y esquema"]
    V --> A["Aceptación y registro de evidencia"]
    V -->|diferencia| F["Detener y diagnosticar"]
```

1. Verificar contenedor, volumen, PostgreSQL 17.12, base, identidad autorizada y espacio disponible. Coordinar una ventana sin escrituras si el objetivo es cotejar el respaldo con un inventario exacto. Registrar hora, SHA operativo y migraciones.
2. Usar pg_dump en formato custom sobre la base identificada. Transmitirlo a GPG AES-256 con entrada privada. Activar pipefail, usar archivo nuevo en un directorio privado y tratar cualquier error de una etapa como fallo del respaldo. Conservar roles y otros objetos globales mediante un procedimiento separado cuando sean necesarios.
3. Comprobar permisos 700 del directorio y 600 del cifrado, nombre único, tamaño y SHA-256. Mantener una copia externa privada. Comparar su huella antes del renombrado definitivo de la descarga. Proteger la huella esperada mediante un canal independiente. Una huella correcta valida los bytes, y la restauración prueba la recuperación.
4. En una instancia aislada de versión compatible, verificar otra vez el archivo y mantener su custodia durante toda la restauración. Usar una base vacía y exigir éxito de GPG y pg_restore. Descartar como evidencia toda restauración parcial. Evitar temporales descifrados y preservar el respaldo original.
5. Comparar conteos, huellas de columnas originales y estructura, secuencias y valor siguiente, PK, FK validadas, UNIQUE, CHECK, índices y disparadores. Verificar historial de migraciones y ausencia de huérfanos, con el [prechequeo oficial](BASE_DE_DATOS.md). Confirmar arranque aislado y comprobaciones HTTP. Los ensayos de escritura usan una base sintética distinta.
6. Registrar resultado y responsable funcional, archivo, huella, fecha, versión, duración y excepciones. No adjuntar dump ni resultados de usuarios a tickets o repositorios.

Ejemplo con servicios locales predefinidos, archivo único y frases ingresadas en terminal privada. La restauración requiere una base vacía y aislada autorizada. Ajusta credenciales y destinos mediante el mecanismo privado del operador. Comprueba el código de salida de cada bloque.

```bash
set -euo pipefail
umask 077
work=$(mktemp -d)
file="$work/tesis.dump.gpg"
pg_dump --dbname='service=tesis_origen' --format=custom |
  gpg --symmetric --cipher-algo AES256 --no-symkey-cache --output "$file"
chmod 600 "$file"
sha256sum "$file"
```

Para verificar una copia, coteja su SHA-256 con la referencia preservada antes de ejecutar el bloque siguiente. Conserva el mismo archivo verificado en una ubicación privada durante la operación.

```bash
set -euo pipefail
gpg --decrypt --no-symkey-cache "$file" |
  pg_restore --exit-on-error --single-transaction --dbname='service=tesis_restauracion_aislada'
```

Consulta el procedimiento de [bases y migraciones](../backend/BASE_DATOS_MIGRACIONES.md). La identidad de clúster y el OID pueden cambiar tras restaurar. Su registro exige cotejo por dos vías y autorización expresa. El inventario debe concordar aunque cambie la identidad técnica.

## Recuperación del servicio

- **Interrupción sin pérdida de datos.** Verificar identidad, disponibilidad, inventario y prechequeo. Recuperar la misma versión desde el checkout aprobado y sus artefactos, con una sola pareja de procesos en loopback. Comprobar HTTP 200/401, CORS y acceso administrativo privado.
- **Retorno de código.** Con una ventana autorizada, validar el checkout de retorno `6823b658818297958824d2d652ae56ef0e8bd478`, su prechequeo contra el esquema actual y el mecanismo privado. Cambiar solo procesos identificados. Verificar datos, puertos y autenticación. Un retorno de versión y una recuperación de datos requieren decisiones separadas.
- **Pérdida de la instancia Cloud.** Verificar qué existe antes de iniciar. Recuperar el código por SHA, secretos desde custodia y copia cifrada externa. Restaurar primero en un destino aislado y comparar integridad. Documentar procedencia, nuevo destino, decisión sobre identidad y mecanismo de retorno. Cualquier sustitución de datos operativos o cambio de identidad exige autorización aparte.
- **Configuración Cloud.** Fase 8.3.6 aplazada por el propietario. Quedan pendientes el ensayo funcional de los nuevos envoltorios, la verificación de retorno íntegro y la publicación. Los pendientes no bloquean las fases documentales. El perfil activo y la versión publicada se conservan.

## Objetivos propuestos para aprobación

Para un piloto, proponer **RPO de hasta 24 h** y **RTO de hasta 8 h hábiles**, sujetos a accesos, infraestructura, responsables y resultado de ensayos cronometrados. Medir RPO como el intervalo desde el último respaldo recuperable hasta el incidente y RTO desde la declaración de interrupción hasta recuperar y validar el servicio.

Candidato de política inicial: un respaldo cifrado diario durante operación, otro antes de un cambio autorizado relevante y retención de 7 diarios, 4 semanales y 3 mensuales cuando la política institucional lo permita. Mantener al menos una copia externa independiente, verificar huellas semanales y ensayar restauración trimestral. Recalibrar tras medir volumen, disponibilidad de custodios y requisitos de conservación o supresión. Las copias de incidentes sujetas a preservación deben tener custodia y fecha de revisión específicas. Ningún plazo constituye compromiso operativo vigente.
