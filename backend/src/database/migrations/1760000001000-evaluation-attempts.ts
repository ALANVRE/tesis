import { MigrationInterface, QueryRunner } from 'typeorm';
import {
  assertLegacyRelations,
  checkDatabaseSchema,
  SchemaCompatibilityError,
} from '../schema-compatibility';

export class EvaluationAttempts1760000001000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    if ((await checkDatabaseSchema(runner)) !== 'heredado') {
      throw new SchemaCompatibilityError(
        'La migración de intentos requiere el esquema heredado compatible.',
      );
    }
    await assertLegacyRelations(runner);
    await runner.query(`
      CREATE TABLE evaluation_catalogs (
        version varchar(64) PRIMARY KEY CHECK (version ~ '^[a-f0-9]{64}$'),
        "testId" integer NOT NULL,
        "instrumento" varchar(30) NOT NULL CHECK (instrumento IN ('CHASIDE', 'GHQ28')),
        preguntas jsonb NOT NULL CHECK (jsonb_typeof(preguntas) = 'array'),
        CONSTRAINT uq_evaluation_catalog_test UNIQUE (version, "testId")
      );

      CREATE FUNCTION protect_evaluation_catalog() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'El catálogo histórico es inmutable';
      END;
      $$;

      CREATE TRIGGER protect_evaluation_catalog_rows
        BEFORE UPDATE OR DELETE ON evaluation_catalogs
        FOR EACH ROW EXECUTE FUNCTION protect_evaluation_catalog();
      CREATE TRIGGER protect_evaluation_catalog_truncate
        BEFORE TRUNCATE ON evaluation_catalogs
        FOR EACH STATEMENT EXECUTE FUNCTION protect_evaluation_catalog();

      CREATE TABLE evaluation_attempts (
        id uuid PRIMARY KEY,
        "studentId" integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        "testId" integer NOT NULL,
        "testNombre" varchar(150) NOT NULL,
        "versionCatalogo" varchar(64) NOT NULL,
        "iniciadoEn" timestamptz NOT NULL DEFAULT clock_timestamp(),
        "venceEn" timestamptz,
        CONSTRAINT fk_evaluation_attempt_test FOREIGN KEY ("testId") REFERENCES tests(id) ON DELETE RESTRICT,
        CONSTRAINT fk_evaluation_attempt_catalog FOREIGN KEY ("versionCatalogo", "testId")
          REFERENCES evaluation_catalogs(version, "testId") ON DELETE RESTRICT,
        CONSTRAINT uq_evaluation_attempt_test UNIQUE (id, "testId"),
        CONSTRAINT ck_evaluation_attempt_deadline CHECK ("venceEn" IS NULL OR "venceEn" > "iniciadoEn")
      );
      CREATE INDEX ix_evaluation_attempt_student ON evaluation_attempts ("studentId");
      CREATE INDEX ix_evaluation_attempt_test ON evaluation_attempts ("testId");

      ALTER TABLE resultados ADD COLUMN "attemptId" uuid,
        ADD CONSTRAINT uq_resultado_attempt UNIQUE ("attemptId"),
        ADD CONSTRAINT fk_resultado_attempt_test FOREIGN KEY ("attemptId", "testId")
          REFERENCES evaluation_attempts(id, "testId") ON DELETE RESTRICT;
    `);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Esta migración conserva la trazabilidad; restaura un respaldo si es necesario.',
      ),
    );
  }
}
