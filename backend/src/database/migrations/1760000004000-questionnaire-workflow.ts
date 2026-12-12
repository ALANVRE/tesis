import { MigrationInterface, QueryRunner } from 'typeorm';

export class QuestionnaireWorkflow1760000004000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      ALTER TABLE public.evaluation_catalogs DROP CONSTRAINT evaluation_catalogs_instrumento_check,
        ADD CONSTRAINT evaluation_catalogs_instrumento_check
        CHECK (instrumento::text = ANY (ARRAY['CHASIDE'::text, 'GHQ28'::text, 'PERSONALIZADO'::text]));
      ALTER TABLE public.evaluation_attempts ADD CONSTRAINT uq_attempt_owner UNIQUE (id, "studentId", "testId");
      ALTER TABLE public.resultados ADD COLUMN "resumenPersonalizado" jsonb;
      CREATE TABLE public.evaluation_participations (
        "studentId" integer REFERENCES public.users(id) ON DELETE RESTRICT,
        "testId" integer REFERENCES public.tests(id) ON DELETE RESTRICT,
        "attemptId" uuid,
        conflicto boolean NOT NULL DEFAULT false,
        PRIMARY KEY ("studentId", "testId"),
        FOREIGN KEY ("attemptId", "studentId", "testId") REFERENCES public.evaluation_attempts(id, "studentId", "testId"),
        CHECK (NOT conflicto OR "attemptId" IS NULL)
      );
      CREATE TABLE public.evaluation_attempt_progress (
        "attemptId" uuid PRIMARY KEY REFERENCES public.evaluation_attempts(id) ON DELETE RESTRICT,
        respuestas jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(respuestas) = 'object'),
        "ultimaPregunta" text,
        revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
        "actualizadoEn" timestamptz NOT NULL DEFAULT clock_timestamp(),
        "operacionId" uuid,
        "huellaOperacion" text,
        CHECK (("operacionId" IS NULL) = ("huellaOperacion" IS NULL))
      );
      CREATE TABLE public.evaluation_retry_authorizations (
        id uuid PRIMARY KEY,
        "studentId" integer NOT NULL,
        "testId" integer NOT NULL,
        "adminId" integer NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
        motivo text NOT NULL CHECK (char_length(btrim(motivo)) BETWEEN 1 AND 500),
        "autorizadoEn" timestamptz NOT NULL DEFAULT clock_timestamp(),
        "consumidoPor" uuid UNIQUE,
        FOREIGN KEY ("studentId", "testId") REFERENCES public.evaluation_participations("studentId", "testId"),
        FOREIGN KEY ("consumidoPor", "studentId", "testId") REFERENCES public.evaluation_attempts(id, "studentId", "testId")
      );
      CREATE UNIQUE INDEX ix_eval_retry_open ON public.evaluation_retry_authorizations ("studentId","testId") WHERE "consumidoPor" IS NULL;
      CREATE INDEX ix_eval_attempt_owner ON public.evaluation_attempts ("studentId","testId");
      WITH ranked AS (
        SELECT a.id, a."studentId", a."testId", r.id IS NULL AS abierto,
          row_number() OVER (PARTITION BY a."studentId",a."testId"
            ORDER BY (r.id IS NULL), r."fechaFinalizacion" DESC NULLS LAST, a."iniciadoEn" DESC, a.id DESC) AS position,
          count(*) FILTER (WHERE r.id IS NULL) OVER (PARTITION BY a."studentId",a."testId") AS abiertos,
          count(r.id) OVER (PARTITION BY a."studentId",a."testId") AS entregados
        FROM public.evaluation_attempts a LEFT JOIN public.resultados r ON r."attemptId"=a.id
      )
      INSERT INTO public.evaluation_participations ("studentId","testId","attemptId",conflicto)
      SELECT "studentId","testId",
        CASE WHEN abiertos > 1 OR (abiertos > 0 AND entregados > 0) THEN NULL ELSE id END,
        abiertos > 1 OR (abiertos > 0 AND entregados > 0)
      FROM ranked WHERE position=1;
    `);
  }

  down(): never {
    throw new Error(
      'El retorno debe conservar los intentos y avances registrados.',
    );
  }
}
