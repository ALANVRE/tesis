import type { EntityManager, QueryRunner } from 'typeorm';

type DatabaseReader = Pick<QueryRunner, 'query'> | Pick<EntityManager, 'query'>;

export interface TableShape {
  kind: string;
  columns: Array<{
    name: string;
    type: string;
    required: boolean;
    default: string | null;
    ownedSequence: boolean;
  }>;
  constraints: Array<{ definition: string; valid: boolean }>;
  triggers: Array<{
    definition: string;
    enabled: string;
    source: string;
  }>;
}

export type SchemaShape = Record<string, TableShape>;

/** Reads schema metadata only. Constraint names are left out because legacy TypeORM generated them. */
export async function inspectSchema(reader: DatabaseReader): Promise<{
  schema: string | null;
  tables: SchemaShape;
}> {
  const rows = (await reader.query(`
    SELECT current_schema() AS schema,
      coalesce(json_object_agg(c.relname, json_build_object(
        'kind', c.relkind,
        'columns', coalesce((
          SELECT json_agg(json_build_object(
            'name', a.attname,
            'type', format_type(a.atttypid, a.atttypmod),
            'required', a.attnotnull,
            'default', CASE WHEN a.attidentity <> '' THEN 'identity'
                            WHEN pg_get_expr(d.adbin, d.adrelid) LIKE 'nextval(%' THEN
                              CASE WHEN EXISTS (
                                SELECT 1 FROM pg_depend dep JOIN pg_sequence seq ON seq.seqrelid = dep.refobjid
                                WHERE dep.classid = 'pg_attrdef'::regclass AND dep.objid = d.oid
                                  AND dep.refclassid = 'pg_class'::regclass
                                  AND seq.seqrelid = to_regclass(pg_get_serial_sequence(
                                    format('%I.%I', n.nspname, c.relname), a.attname))
                                  AND seq.seqtypid = a.atttypid AND seq.seqincrement = 1 AND NOT seq.seqcycle
                              ) THEN 'sequence' ELSE 'incompatible sequence' END
                            ELSE pg_get_expr(d.adbin, d.adrelid) END,
            'ownedSequence', pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname)
              IS NOT NULL
          ) ORDER BY a.attname)
          FROM pg_attribute a
          LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
          WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
        ), '[]'::json),
        'constraints', coalesce((
          SELECT json_agg(json_build_object(
            'definition', pg_get_constraintdef(co.oid),
            'valid', co.convalidated
          ) ORDER BY pg_get_constraintdef(co.oid))
          FROM pg_constraint co WHERE co.conrelid = c.oid
        ), '[]'::json),
        'triggers', coalesce((
          SELECT json_agg(json_build_object(
            'definition', pg_get_triggerdef(t.oid),
            'enabled', t.tgenabled,
            'source', btrim(p.prosrc)
          ) ORDER BY t.tgname)
          FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
          WHERE t.tgrelid = c.oid AND NOT t.tgisinternal
        ), '[]'::json)
      )) FILTER (WHERE c.oid IS NOT NULL), '{}'::json) AS tables
    FROM pg_namespace n JOIN pg_class c ON c.relnamespace = n.oid
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
  `)) as Array<{ schema: string | null; tables: SchemaShape }>;
  return rows[0];
}
