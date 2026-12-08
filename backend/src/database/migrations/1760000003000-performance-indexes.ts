import type { MigrationInterface, QueryRunner } from 'typeorm';

export const phase6Indexes = {
  ix_assignments_student_test:
    'CREATE INDEX ix_assignments_student_test ON public.test_assignments USING btree ("estudianteId", "testId") WHERE ("estudianteId" IS NOT NULL)',
  ix_assignments_group_test:
    'CREATE INDEX ix_assignments_group_test ON public.test_assignments USING btree ("grupoId", "testId") WHERE ("grupoId" IS NOT NULL)',
  ix_results_type_date_id:
    'CREATE INDEX ix_results_type_date_id ON public.resultados USING btree (tipo, "fechaFinalizacion" DESC, id DESC)',
  ix_results_date_id:
    'CREATE INDEX ix_results_date_id ON public.resultados USING btree ("fechaFinalizacion" DESC, id DESC)',
};

export class PerformanceIndexes1760000003000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    for (const definition of Object.values(phase6Indexes)) {
      await runner.query(definition);
    }
  }

  async down(runner: QueryRunner): Promise<void> {
    for (const name of Object.keys(phase6Indexes).reverse()) {
      await runner.query(`DROP INDEX public.${name}`);
    }
  }
}
