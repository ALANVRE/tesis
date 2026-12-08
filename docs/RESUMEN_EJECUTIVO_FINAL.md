# Resumen ejecutivo final

El proyecto de tesis ALANVRE/tesis aborda la gestión y trazabilidad de evaluaciones de orientación vocacional y salud general. Su objetivo técnico es que la asignación, las respuestas, el cálculo y la consulta se integren en un flujo verificable. Cada entrega queda asociada con un intento y con el catálogo exacto que se presentó al estudiante.

## Funciones y arquitectura

- El administrador consulta estudiantes, gestiona grupos y asignaciones, prepara borradores, publica cambios permitidos y consulta resultados.
- El estudiante responde CHASIDE y GHQ-28 cuando tiene una asignación válida, revisa sus respuestas y recibe confirmación del envío.
- Los catálogos históricos permanecen inmutables. Un reintento idéntico devuelve el mismo resultado. Las publicaciones posteriores preservan las versiones usadas en intentos anteriores.
- El panel administrativo exporta la página visible como XML compatible con Excel y permite imprimir el detalle desde el navegador.

React y Vite presentan la interfaz. NestJS expone la API REST y verifica identidad JWT, roles y pertenencia de los recursos. TypeORM persiste en PostgreSQL 17.12 y el prechequeo controla la compatibilidad de esquema. Consulta la [arquitectura](ARQUITECTURA.md) y las [reglas de negocio](REGLAS_DE_NEGOCIO.md).

## Resultado y alcance

El código operativo corresponde a `dab2d59a3755d7f4e86e15e4223ea153a2a671c5`. El cierre documental parte de `80714195cd369c188652ebfdf749e027e8a544f7`. La regresión final reunió 184 pruebas automatizadas. La aceptación sintética anterior cubrió los flujos principales y navegación por teclado en seis anchos. El [acta](ACTA_CIERRE_TECNICO.md) registra la comprobación de operación e integridad. El [inventario](INVENTARIO_ENTREGABLES.md) identifica versiones, documentos y evidencias.

La [demostración](GUIA_DEMOSTRACION.md) se limita a un entorno privado, aislado y con datos sintéticos. CHASIDE proporciona orientación vocacional. GHQ-28 produce puntuaciones de salud general cuya interpretación requiere revisión profesional. El prototipo carece de diagnóstico clínico, reanudación general y vista estudiantil de puntuaciones personales. La aprobación psicométrica, las políticas de conservación y la revisión normativa siguen pendientes.

El cierre técnico del prototipo está documentado. La evaluación académica de la tesis y la aprobación institucional permanecen pendientes. El piloto con datos reales y el despliegue productivo están fuera de la autorización. El [plan institucional](PLAN_PENDIENTES_INSTITUCIONALES.md) define qué evidencia se necesita para reconsiderar esos límites.
