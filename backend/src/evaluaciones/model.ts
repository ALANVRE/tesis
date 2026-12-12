import { BadRequestException, NotFoundException } from '@nestjs/common';

export function requireWorkflow() {
  if (process.env.EVALUATION_WORKFLOW !== '1') throw new NotFoundException();
}

export const CUSTOM = 'PERSONALIZADO';
export const questionKinds = [
  'unica',
  'multiple',
  'binaria',
  'likert',
  'abierta',
] as const;
export type Kind = (typeof questionKinds)[number];
export type Answer = string | string[];
export type Answers = Record<string, Answer>;
export interface Option {
  id: string;
  label: string;
  points: number;
  value?: number;
}
export interface Question {
  id: string;
  text: string;
  help: string;
  kind: Kind;
  required: boolean;
  options: Option[];
  maxSelection: number | null;
  maxLength: number | null;
}
export interface CustomDraft {
  name: string;
  description: string;
  instructions: string;
  category: string;
  durationMinutes: number | null;
  scored: boolean;
  questions: Question[];
}

const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const bytes = 80 * 1024;

function check(value: unknown, message: string): asserts value {
  if (!value) throw new BadRequestException(message);
}

function object(value: unknown, allowed: string[]): Record<string, unknown> {
  check(
    value && typeof value === 'object' && !Array.isArray(value),
    'Objeto inválido.',
  );
  const row = value as Record<string, unknown>;
  check(
    Object.keys(row).every((key) => allowed.includes(key)),
    'Se recibió un campo no admitido.',
  );
  return row;
}

function text(value: unknown, limit: number): string {
  check(
    typeof value === 'string' && value.length <= limit && !value.includes('\0'),
    'Texto inválido o demasiado largo.',
  );
  return value.trim();
}

function integer(value: unknown, min: number, max: number): number {
  check(
    typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value >= min &&
      value <= max,
    'Valor numérico fuera del rango.',
  );
  return value;
}

export function validateDraft(value: unknown, publish = false): CustomDraft {
  check(
    value && Buffer.byteLength(JSON.stringify(value)) <= bytes,
    'El cuestionario supera 80 KiB.',
  );
  const row = object(value, [
    'name',
    'description',
    'instructions',
    'category',
    'durationMinutes',
    'scored',
    'questions',
  ]);
  const name = text(row.name, 150);
  check(
    name &&
      typeof row.scored === 'boolean' &&
      Array.isArray(row.questions) &&
      row.questions.length <= 60,
    'Nombre, puntuación o preguntas inválidos.',
  );
  check(!publish || row.questions.length > 0, 'Agrega al menos una pregunta.');
  const questions = row.questions.map((input: unknown): Question => {
    const q = object(input, [
      'id',
      'text',
      'help',
      'kind',
      'required',
      'options',
      'maxSelection',
      'maxLength',
    ]);
    const id = text(q.id, 36);
    const statement = text(q.text, 300);
    const kind = q.kind as Kind;
    check(
      uuid.test(id) &&
        questionKinds.includes(kind) &&
        typeof q.required === 'boolean' &&
        Array.isArray(q.options),
      'Identificador o tipo de pregunta inválido.',
    );
    check(
      !publish || statement,
      'Todas las preguntas deben tener un enunciado.',
    );
    check(
      q.options.length <= 10 && (kind !== 'abierta' || q.options.length === 0),
      'Cantidad de opciones inválida.',
    );
    const options = q.options.map((inputOption: unknown): Option => {
      const o = object(inputOption, ['id', 'label', 'points', 'value']);
      const optId = text(o.id, 36);
      const label = text(o.label, 60);
      check(uuid.test(optId) && (!publish || label), 'Opción inválida.');
      const points = integer(o.points, 0, 1000);
      return kind === 'likert'
        ? { id: optId, label, points, value: integer(o.value, -100, 100) }
        : { id: optId, label, points };
    });
    check(
      new Set(options.map((o) => o.id)).size === options.length,
      'Identificador de opción duplicado.',
    );
    if (publish && kind !== 'abierta') {
      check(
        options.length >= 2 &&
          new Set(options.map((o) => o.label.toLowerCase())).size ===
            options.length,
        'Las opciones deben estar completas y ser distintas.',
      );
      check(
        kind !== 'binaria' ||
          (options.length === 2 &&
            options[0].label === 'Sí' &&
            options[1].label === 'No'),
        'Sí/No requiere las opciones Sí y No.',
      );
      check(
        kind !== 'likert' ||
          options.every((o, i) => !i || o.value! > options[i - 1].value!),
        'Los valores Likert deben ser estrictamente ascendentes.',
      );
    }
    return {
      id,
      text: statement,
      help: text(q.help, 160),
      kind,
      required: q.required,
      options,
      maxSelection:
        kind === 'multiple' && q.maxSelection !== null
          ? integer(q.maxSelection, 1, Math.max(options.length, 1))
          : null,
      maxLength: kind === 'abierta' ? integer(q.maxLength, 1, 500) : null,
    };
  });
  check(
    new Set(questions.map((q) => q.id)).size === questions.length,
    'Identificador de pregunta duplicado.',
  );
  check(
    questions.filter((q) => q.kind === 'abierta').length <= 12,
    'Se permiten hasta 12 preguntas abiertas.',
  );
  return {
    name,
    description: text(row.description, 1000),
    instructions: text(row.instructions, 1500),
    category: text(row.category, 80),
    durationMinutes:
      row.durationMinutes === null
        ? null
        : integer(row.durationMinutes, 1, 720),
    scored: row.scored,
    questions,
  };
}

export function validateCustomAnswers(
  questions: Question[],
  input: unknown,
  complete = false,
): Answers {
  const values = object(
    input,
    questions.map((q) => q.id),
  );
  const result: Answers = {};
  for (const q of questions) {
    const value = values[q.id];
    if (value === undefined) {
      check(!complete || !q.required, 'Faltan preguntas obligatorias.');
      continue;
    }
    if (q.kind === 'abierta') {
      const answer = text(value, q.maxLength ?? 0);
      check(answer, 'Respuesta abierta vacía.');
      result[q.id] = answer;
      continue;
    }
    const allowed = q.options.map((o) => o.id);
    if (q.kind === 'multiple') {
      check(
        Array.isArray(value) &&
          value.length > 0 &&
          value.length <= (q.maxSelection ?? allowed.length) &&
          new Set(value).size === value.length &&
          value.every(
            (v: unknown) => typeof v === 'string' && allowed.includes(v),
          ),
        'Selección múltiple inválida.',
      );
      result[q.id] = allowed.filter((id) => value.includes(id));
    } else {
      check(
        typeof value === 'string' && allowed.includes(value),
        'Opción inválida.',
      );
      result[q.id] = value;
    }
  }
  return result;
}

export function customScore(draft: CustomDraft, answers: Answers) {
  if (!draft.scored) return { puntuado: false, obtenido: null, maximo: null };
  let obtenido = 0;
  let maximo = 0;
  for (const q of draft.questions) {
    if (q.kind === 'abierta') continue;
    const answer = answers[q.id];
    const picked = Array.isArray(answer) ? answer : answer ? [answer] : [];
    const limit =
      q.kind === 'multiple' ? (q.maxSelection ?? q.options.length) : 1;
    obtenido += q.options
      .filter((o) => picked.includes(o.id))
      .reduce((total, o) => total + o.points, 0);
    maximo += q.options
      .map((o) => o.points)
      .sort((a, b) => b - a)
      .slice(0, limit)
      .reduce((total, score) => total + score, 0);
  }
  return { puntuado: true, obtenido, maximo };
}
