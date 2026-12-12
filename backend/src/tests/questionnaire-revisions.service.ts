import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { Pregunta } from '../preguntas/entities/pregunta.entity';
import { EvaluationCatalog } from '../resultados/entities/evaluation-catalog.entity';
import {
  EvaluationError,
  prepareCatalog,
} from '../resultados/evaluation-engine';
import type {
  DraftContentDto,
  SaveDraftDto,
} from './dto/questionnaire-draft.dto';
import {
  QuestionnaireDraft,
  QuestionnairePublication,
} from './entities/questionnaire-revision.entity';
import { Test } from './entities/test.entity';

export function isProtectedInstrument(type: string): boolean {
  return type === 'CHASIDE' || type === 'GHQ28';
}

export function assertUnpublishedAccess(type: string) {
  if (isProtectedInstrument(type) || type === 'PERSONALIZADO') {
    throw new ConflictException(
      'Usa el editor de borradores y publicación de cuestionarios.',
    );
  }
}

const whitespace = (value: string) => value.trim().replace(/\s+/g, ' ');

export function publicationIssues(
  current: DraftContentDto,
  proposed: DraftContentDto,
): string[] {
  if (current.preguntas.length !== proposed.preguntas.length) {
    return ['El alta o retiro de preguntas requiere validación institucional.'];
  }
  return current.preguntas.flatMap((question, index) => {
    const next = proposed.preguntas[index];
    if (
      question.id !== next.id ||
      question.area !== next.area ||
      question.tipo !== next.tipo ||
      question.opciones.some((option, i) => option !== next.opciones[i]) ||
      question.opciones.length !== next.opciones.length ||
      whitespace(question.texto) !== whitespace(next.texto)
    ) {
      return [
        `Pregunta ${index + 1}: el orden, enunciado, clasificación y opciones vigentes requieren validación institucional.`,
      ];
    }
    return [];
  });
}

function metadataDiff(
  current: DraftContentDto,
  next: DraftContentDto,
): string[] {
  const changes = [];
  if (current.nombre !== next.nombre) changes.push('Nombre');
  if (current.descripcion !== next.descripcion) changes.push('Descripción');
  if (current.instrucciones !== next.instrucciones)
    changes.push('Instrucciones de presentación');
  if (current.activo !== next.activo)
    changes.push(next.activo ? 'Activación' : 'Desactivación');
  if (current.preguntas.some((q, i) => q.texto !== next.preguntas[i]?.texto))
    changes.push('Espaciado de preguntas');
  return changes;
}

@Injectable()
export class QuestionnaireRevisionsService {
  constructor(private readonly database: DataSource) {}

  view(id: number) {
    return this.database.transaction('REPEATABLE READ', (manager) =>
      this.details(manager, id),
    );
  }

  open(id: number, actor: number) {
    return this.database.transaction(async (manager) => {
      const test = await this.protectedTest(manager, id, true);
      const draft = await manager.findOneBy(QuestionnaireDraft, { testId: id });
      if (!draft) {
        await manager.insert(QuestionnaireDraft, {
          testId: id,
          revision: randomUUID(),
          baseVersion: test.versionPublicada,
          contenido: await this.current(manager, test),
          actualizadoPor: actor,
        });
      }
      return this.details(manager, id);
    });
  }

  save(id: number, dto: SaveDraftDto, actor: number) {
    return this.database.transaction(async (manager) => {
      const test = await this.protectedTest(manager, id, true);
      await this.checkedDraft(manager, test, dto.revision);
      const content = dto.contenido;
      const options = test.tipo === 'CHASIDE' ? 2 : 4;
      const official = await this.current(manager, test);
      const areas = new Set(official.preguntas.map((row) => row.area));
      const classifications = new Set(
        official.preguntas.map((row) => row.tipo),
      );
      if (
        content.preguntas.some(
          (row) => !areas.has(row.area) || !classifications.has(row.tipo),
        )
      ) {
        throw new BadRequestException(
          'El área y la clasificación deben pertenecer al instrumento.',
        );
      }
      const ids = content.preguntas.flatMap((question) =>
        question.id == null ? [] : [question.id],
      );
      if (
        new Set(ids).size !== ids.length ||
        ids.some(
          (questionId) => !official.preguntas.some((q) => q.id === questionId),
        )
      ) {
        throw new BadRequestException(
          'Las referencias deben pertenecer al cuestionario y ser únicas.',
        );
      }
      if (
        content.preguntas.some(
          (row) =>
            row.opciones.length !== options ||
            new Set(row.opciones.map(whitespace)).size !== options,
        )
      ) {
        throw new BadRequestException(
          `Cada pregunta debe tener ${options} opciones distintas.`,
        );
      }
      await manager.update(
        QuestionnaireDraft,
        { testId: id },
        {
          revision: randomUUID(),
          contenido: content,
          actualizadoPor: actor,
          actualizadoEn: new Date(),
        },
      );
      return this.details(manager, id);
    });
  }

  publish(id: number, revision: string, actor: number) {
    return this.database.transaction(async (manager) => {
      const test = await this.protectedTest(manager, id, true);
      const draft = await this.checkedDraft(manager, test, revision);
      const original = await this.current(manager, test);
      const proposed: DraftContentDto = {
        ...draft.contenido,
        nombre: draft.contenido.nombre.trim(),
        descripcion: draft.contenido.descripcion.trim(),
        instrucciones: draft.contenido.instrucciones.trim(),
      };
      const issues = publicationIssues(original, proposed);
      if (issues.length) throw new ConflictException(issues);
      const changes = metadataDiff(original, proposed);
      if (!changes.length)
        throw new ConflictException(
          'El borrador no contiene cambios para publicar.',
        );
      const officialQuestions = await manager.find(Pregunta, {
        where: { testId: id },
        order: { orden: 'ASC', id: 'ASC' },
      });
      const nextQuestions = officialQuestions.map((question, index) => ({
        ...question,
        texto: proposed.preguntas[index].texto,
      }));
      if (test.versionPublicada === null) {
        await this.snapshot(
          manager,
          test,
          0,
          original,
          officialQuestions,
          null,
          'Línea base registrada al iniciar el historial.',
        );
      }
      const next = (test.versionPublicada ?? 0) + 1;
      await this.snapshot(
        manager,
        test,
        next,
        proposed,
        nextQuestions,
        actor,
        changes.join(' · '),
      );
      for (const [index, question] of nextQuestions.entries()) {
        if (question.texto !== officialQuestions[index].texto) {
          await manager.update(
            Pregunta,
            { id: question.id, testId: id },
            { texto: question.texto },
          );
        }
      }
      await manager.update(Test, id, {
        nombre: proposed.nombre,
        descripcion: proposed.descripcion,
        activo: proposed.activo,
        instrucciones: proposed.instrucciones,
        versionPublicada: next,
      });
      await manager.delete(QuestionnaireDraft, { testId: id });
      return this.details(manager, id);
    });
  }

  async detailVersion(id: number, number: number) {
    const publication = await this.database.manager.findOneBy(
      QuestionnairePublication,
      { testId: id, numero: number },
    );
    if (!publication) throw new NotFoundException('Versión no registrada.');
    return publication;
  }

  private async snapshot(
    manager: EntityManager,
    test: Test,
    number: number,
    content: DraftContentDto,
    questions: Pregunta[],
    actor: number | null,
    summary: string,
  ) {
    try {
      const catalog = prepareCatalog(test.id, test.tipo, questions);
      await manager
        .createQueryBuilder()
        .insert()
        .into(EvaluationCatalog)
        .values({
          version: catalog.version,
          testId: test.id,
          instrumento: catalog.type,
          preguntas: [...catalog.questions.values()],
        })
        .orIgnore()
        .execute();
      await manager.insert(QuestionnairePublication, {
        testId: test.id,
        numero: number,
        versionCatalogo: catalog.version,
        contenido: content,
        publicadoPor: actor,
        publicadoEn: actor === null ? null : new Date(),
        resumen: summary,
      });
    } catch (error) {
      if (error instanceof EvaluationError)
        throw new ConflictException(error.message);
      throw error;
    }
  }

  private async protectedTest(
    manager: EntityManager,
    id: number,
    write = false,
  ) {
    const test = await manager.findOne(Test, {
      where: { id },
      ...(write ? { lock: { mode: 'pessimistic_write' } } : {}),
    });
    if (!test || !isProtectedInstrument(test.tipo))
      throw new NotFoundException('Instrumento no disponible.');
    return test;
  }

  private async checkedDraft(
    manager: EntityManager,
    test: Test,
    revision: string,
  ) {
    const draft = await manager.findOneBy(QuestionnaireDraft, {
      testId: test.id,
    });
    if (
      !draft ||
      draft.revision !== revision ||
      draft.baseVersion !== test.versionPublicada
    ) {
      throw new ConflictException(
        'El borrador cambió en otra sesión. Recarga antes de continuar.',
      );
    }
    return draft;
  }

  private async current(
    manager: EntityManager,
    test: Test,
  ): Promise<DraftContentDto> {
    const questions = await manager.find(Pregunta, {
      where: { testId: test.id },
      order: { orden: 'ASC', id: 'ASC' },
    });
    return {
      nombre: test.nombre,
      descripcion: test.descripcion,
      instrucciones: test.instrucciones ?? '',
      activo: test.activo,
      preguntas: questions.map(({ id, texto, opciones, area, tipo }) => ({
        id,
        texto,
        opciones,
        area,
        tipo,
      })),
    };
  }

  private async details(manager: EntityManager, id: number) {
    const test = await this.protectedTest(manager, id);
    const current = await this.current(manager, test);
    const draft = await manager.findOneBy(QuestionnaireDraft, { testId: id });
    const history = await manager.query<
      Array<{
        numero: number;
        publicadoEn: Date | null;
        responsable: string | null;
        resumen: string;
      }>
    >(
      `SELECT p.numero, p."publicadoEn", u.nombre AS responsable, p.resumen
        FROM questionnaire_publications p LEFT JOIN users u ON u.id=p."publicadoPor"
        WHERE p."testId"=$1 ORDER BY p.numero DESC`,
      [id],
    );
    return {
      test: { ...test, versionFecha: history[0]?.publicadoEn ?? null },
      current,
      draft,
      history,
      issues: draft ? publicationIssues(current, draft.contenido) : [],
    };
  }
}
