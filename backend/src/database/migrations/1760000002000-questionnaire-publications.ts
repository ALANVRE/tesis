import type { MigrationInterface, QueryRunner } from 'typeorm';

export class QuestionnairePublications1760000002000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      CREATE TABLE questionnaire_drafts (
        "testId" integer PRIMARY KEY REFERENCES tests(id) ON DELETE RESTRICT,
        revision uuid NOT NULL,
        "baseVersion" integer,
        contenido jsonb NOT NULL CHECK (jsonb_typeof(contenido) = 'object'),
        "actualizadoPor" integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        "actualizadoEn" timestamptz NOT NULL DEFAULT clock_timestamp()
      );
      CREATE TABLE questionnaire_publications (
        "testId" integer NOT NULL REFERENCES tests(id) ON DELETE RESTRICT,
        numero integer NOT NULL CHECK (numero >= 0),
        "versionCatalogo" varchar(64) NOT NULL,
        contenido jsonb NOT NULL CHECK (jsonb_typeof(contenido) = 'object'),
        "publicadoPor" integer REFERENCES users(id) ON DELETE RESTRICT,
        "publicadoEn" timestamptz,
        resumen text NOT NULL,
        PRIMARY KEY ("testId", numero),
        FOREIGN KEY ("versionCatalogo", "testId")
          REFERENCES evaluation_catalogs(version, "testId") ON DELETE RESTRICT,
        CHECK ((numero = 0 AND "publicadoPor" IS NULL AND "publicadoEn" IS NULL)
          OR (numero > 0 AND "publicadoPor" IS NOT NULL AND "publicadoEn" IS NOT NULL))
      );
      CREATE TRIGGER protect_questionnaire_publication_rows
        BEFORE UPDATE OR DELETE ON questionnaire_publications
        FOR EACH ROW EXECUTE FUNCTION protect_evaluation_catalog();
      CREATE TRIGGER protect_questionnaire_publication_truncate
        BEFORE TRUNCATE ON questionnaire_publications
        FOR EACH STATEMENT EXECUTE FUNCTION protect_evaluation_catalog();
      ALTER TABLE tests ADD COLUMN instrucciones text,
        ADD COLUMN "versionPublicada" integer,
        ADD CONSTRAINT fk_tests_publication FOREIGN KEY (id, "versionPublicada")
          REFERENCES questionnaire_publications("testId", numero) ON DELETE RESTRICT;
      ALTER TABLE evaluation_attempts ADD COLUMN "versionPublicada" integer,
        ADD CONSTRAINT fk_attempt_publication FOREIGN KEY ("testId", "versionPublicada")
          REFERENCES questionnaire_publications("testId", numero) ON DELETE RESTRICT;
    `);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'El historial publicado debe conservarse. Usa una restauración autorizada.',
      ),
    );
  }
}
