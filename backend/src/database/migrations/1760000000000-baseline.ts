import { MigrationInterface, QueryRunner } from 'typeorm';
import {
  checkDatabaseSchema,
  SchemaCompatibilityError,
} from '../schema-compatibility';

/** Registers the pre-attempt schema on existing databases and creates it on fresh ones. */
export class Baseline1760000000000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    const state = await checkDatabaseSchema(runner);
    if (state === 'heredado') return;
    if (state !== 'vacio')
      throw new SchemaCompatibilityError(
        'La línea base requiere un esquema vacío o heredado compatible.',
      );
    await runner.query(`
      CREATE TABLE grupos (
        id serial PRIMARY KEY, nombre varchar(150) NOT NULL, descripcion text,
        "fechaCreacion" timestamp NOT NULL DEFAULT now()
      );
      CREATE TABLE users (
        id serial PRIMARY KEY, email varchar(150) NOT NULL UNIQUE,
        password varchar(255) NOT NULL, nombre varchar(150) NOT NULL,
        rol varchar(20) NOT NULL DEFAULT 'student', "grupoId" integer,
        "fechaCreacion" timestamp NOT NULL DEFAULT now()
      );
      CREATE TABLE tests (
        id serial PRIMARY KEY, nombre varchar(150) NOT NULL, descripcion text NOT NULL,
        activo boolean NOT NULL DEFAULT true, tiempo varchar(50) NOT NULL,
        preguntas integer NOT NULL, tipo varchar(30) NOT NULL DEFAULT 'CHASIDE',
        "fechaCreacion" timestamp NOT NULL DEFAULT now()
      );
      CREATE TABLE preguntas (
        id serial PRIMARY KEY, "testId" integer NOT NULL, texto text NOT NULL,
        opciones json NOT NULL, area varchar(50) NOT NULL, tipo varchar(50) NOT NULL,
        orden integer NOT NULL DEFAULT 0
      );
      CREATE TABLE test_assignments (
        id serial PRIMARY KEY, "testId" integer NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
        "grupoId" integer REFERENCES grupos(id) ON DELETE CASCADE,
        "estudianteId" integer REFERENCES users(id) ON DELETE CASCADE,
        "fechaAsignacion" timestamp NOT NULL DEFAULT now()
      );
      CREATE TABLE resultados (
        id serial PRIMARY KEY, estudiante varchar(150) NOT NULL, "testId" integer NOT NULL,
        "testNombre" varchar(150) NOT NULL, respuestas json NOT NULL,
        "perfilVocacional" json, tipo varchar(30),
        "fechaFinalizacion" timestamp NOT NULL DEFAULT now()
      );
    `);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'La línea base conserva los datos; restaura un respaldo si es necesario.',
      ),
    );
  }
}
