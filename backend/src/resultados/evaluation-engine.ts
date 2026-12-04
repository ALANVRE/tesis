import { createHash } from 'node:crypto';
import type { Pregunta } from '../preguntas/entities/pregunta.entity';

type CatalogQuestion = Pick<
  Pregunta,
  'id' | 'testId' | 'orden' | 'texto' | 'area' | 'tipo' | 'opciones'
>;

const chasideAreas = {
  C: 'Administrativas y Contables',
  H: 'Humanísticas y Sociales',
  A: 'Artísticas',
  S: 'Medicina y Ciencias de la Salud',
  I: 'Ingenierías y Computación',
  D: 'Defensa y Seguridad',
  E: 'Ciencias Exactas y Agrarias',
};

const ghqDimensions = {
  psicosomaticos: 'psicosomaticos',
  ansiedad: 'ansiedad',
  disfuncion_social: 'disfuncionSocial',
  depresion: 'depresion',
} as const;

type Catalog = {
  type: 'CHASIDE' | 'GHQ28';
  version: string;
  questions: ReadonlyMap<string, CatalogQuestion>;
};

export class EvaluationError extends Error {
  constructor(
    readonly kind: 'catalog' | 'answers' | 'version',
    message: string,
  ) {
    super(message);
  }
}

export function prepareCatalog(
  testId: number,
  type: string,
  questions: readonly CatalogQuestion[],
): Catalog {
  const invalidCatalog = () =>
    new EvaluationError(
      'catalog',
      'El catálogo de esta evaluación no está disponible',
    );

  if (type !== 'CHASIDE' && type !== 'GHQ28') throw invalidCatalog();
  const isChaside = type === 'CHASIDE';
  if (questions.length !== (isChaside ? 98 : 28)) throw invalidCatalog();

  const byId = new Map<string, CatalogQuestion>();
  const texts = new Set<string>();
  const areas = new Map<string, number>();
  const ordered = [...questions].sort(
    (a, b) => a.orden - b.orden || a.id - b.id,
  );

  for (const question of ordered) {
    const id = String(question.id);
    const text = question.texto.trim().replace(/\s+/g, ' ').toLowerCase();
    const options = question.opciones;
    if (
      question.testId !== testId ||
      !Number.isSafeInteger(question.id) ||
      question.id < 1 ||
      !Number.isInteger(question.orden) ||
      byId.has(id) ||
      !text ||
      texts.has(text) ||
      !Array.isArray(options) ||
      options.length !== (isChaside ? 2 : 4) ||
      Array.from(options).some(
        (option) => typeof option !== 'string' || !option.trim(),
      ) ||
      new Set(options.map((option) => option.trim())).size !== options.length
    ) {
      throw invalidCatalog();
    }

    if (isChaside) {
      if (
        !Object.hasOwn(chasideAreas, question.area) ||
        (question.tipo !== 'Interes' && question.tipo !== 'Aptitud') ||
        !options.includes('Sí') ||
        !options.includes('No')
      ) {
        throw invalidCatalog();
      }
    } else if (
      !Object.hasOwn(ghqDimensions, question.area) ||
      question.tipo !== 'GHQ28'
    ) {
      throw invalidCatalog();
    }

    byId.set(id, question);
    texts.add(text);
    areas.set(question.area, (areas.get(question.area) ?? 0) + 1);
  }

  if (
    isChaside
      ? areas.size !== 7
      : Object.keys(ghqDimensions).some(
          (dimension) => areas.get(dimension) !== 7,
        )
  ) {
    throw invalidCatalog();
  }

  const content = ordered.map(({ id, orden, texto, area, tipo, opciones }) => [
    id,
    orden,
    texto,
    area,
    tipo,
    opciones,
  ]);
  const version = createHash('sha256')
    .update(JSON.stringify([testId, type, content]))
    .digest('hex');
  return { type, version, questions: byId };
}

export function calculateResult(
  catalog: Catalog,
  version: string,
  responses: Readonly<Record<string, unknown>>,
) {
  if (version !== catalog.version) {
    throw new EvaluationError(
      'version',
      'Las preguntas cambiaron. Vuelve a cargar la evaluación',
    );
  }
  for (const [id, answer] of Object.entries(responses)) {
    if (
      typeof answer !== 'string' ||
      !catalog.questions.get(id)?.opciones.includes(answer)
    ) {
      throw new EvaluationError(
        'answers',
        'Hay una respuesta o pregunta inválida',
      );
    }
  }
  if (Object.keys(responses).length !== catalog.questions.size) {
    throw new EvaluationError('answers', 'Debes responder todas las preguntas');
  }

  if (catalog.type === 'CHASIDE') {
    const areas = Object.entries(chasideAreas).map(([letra, areaNombre]) => ({
      letra,
      areaNombre,
      puntosInteres: 0,
      puntosAptitud: 0,
      puntuacionTotal: 0,
    }));
    const byArea = new Map(areas.map((area) => [area.letra, area]));
    for (const [id, question] of catalog.questions) {
      if (responses[id] === 'Sí') {
        const area = byArea.get(question.area)!;
        if (question.tipo === 'Interes') area.puntosInteres++;
        else area.puntosAptitud++;
        area.puntuacionTotal++;
      }
    }
    return areas.sort((a, b) => b.puntuacionTotal - a.puntuacionTotal);
  }

  const dimensions = {
    psicosomaticos: 0,
    ansiedad: 0,
    disfuncionSocial: 0,
    depresion: 0,
  };
  let total = 0;
  for (const [id, question] of catalog.questions) {
    if (question.opciones.indexOf(responses[id] as string) >= 2) {
      dimensions[ghqDimensions[question.area as keyof typeof ghqDimensions]]++;
      total++;
    }
  }
  return { ...dimensions, total };
}
