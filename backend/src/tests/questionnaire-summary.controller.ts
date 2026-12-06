import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('gestion')
@Roles(['admin'])
export class QuestionnaireSummaryController {
  constructor(private readonly database: DataSource) {}

  @Get('estudiantes/:id/evaluaciones')
  async studentEvaluations(@Param('id', ParseIntPipe) id: number) {
    const [student] = await this.database.query<Array<{ id: number }>>(
      "SELECT id FROM users WHERE id=$1 AND rol='student'",
      [id],
    );
    if (!student) throw new NotFoundException('Estudiante no encontrado.');
    return this.database.query<
      Array<{
        id: number;
        nombre: string;
        asignado: boolean;
        completados: number;
      }>
    >(
      `
      WITH status AS (
        SELECT t.id, t.nombre,
          EXISTS(SELECT FROM test_assignments a JOIN users u ON u.id=$1
            WHERE a."testId"=t.id AND (a."estudianteId"=u.id OR a."grupoId"=u."grupoId")) AS asignado,
          (SELECT count(*)::int FROM evaluation_attempts e JOIN resultados r ON r."attemptId"=e.id
            WHERE e."testId"=t.id AND e."studentId"=$1) AS completados
        FROM tests t
      )
      SELECT * FROM status WHERE asignado OR completados>0 ORDER BY nombre
    `,
      [id],
    );
  }

  @Get('resumen')
  async summary() {
    const [counts] = await this.database.query<
      Array<{
        estudiantes: number;
        grupos: number;
        cuestionarios: number;
        asignaciones: number;
        completadas: number;
        resultados: number;
        activos: number;
        actividad: Array<{ dia: string; total: number }>;
      }>
    >(`
      SELECT (SELECT count(*)::int FROM users WHERE rol='student') AS estudiantes,
        (SELECT count(*)::int FROM grupos) AS grupos,
        test_counts.total AS cuestionarios,
        (SELECT count(*)::int FROM test_assignments) AS asignaciones,
        (SELECT count(*)::int FROM resultados WHERE "attemptId" IS NOT NULL) AS completadas,
        (SELECT count(*)::int FROM resultados) AS resultados,
        test_counts.activos,
        coalesce((SELECT json_agg(q ORDER BY q.dia)
          FROM (SELECT "fechaFinalizacion"::date AS dia, count(*)::int AS total
          FROM resultados WHERE "fechaFinalizacion" >=
            timezone('UTC', now())::date - interval '6 days'
          GROUP BY 1) q), '[]'::json) AS actividad
      FROM (SELECT count(*)::int AS total, (count(*) FILTER (WHERE activo))::int AS activos
        FROM tests) test_counts
    `);
    return counts;
  }
}
