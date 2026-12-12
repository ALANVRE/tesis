import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { Test } from '../tests/entities/test.entity';
import { CUSTOM, CustomDraft, validateDraft } from './model';

export interface DraftRow {
  revision: string;
  contenido: CustomDraft;
  actualizadoEn: Date;
}

@Injectable()
export class CustomQuestionnaires {
  constructor(private readonly db: DataSource) {}

  private async find(manager: EntityManager, id: number, write = false) {
    const test = await manager.findOne(Test, {
      where: { id, tipo: CUSTOM },
      ...(write ? { lock: { mode: 'pessimistic_write' } } : {}),
    });
    if (!test) throw new NotFoundException('Cuestionario no encontrado.');
    return test;
  }

  private async view(manager: EntityManager, test: Test) {
    const [draft] = await manager.query<DraftRow[]>(
      'SELECT revision, contenido, "actualizadoEn" FROM questionnaire_drafts WHERE "testId"=$1',
      [test.id],
    );
    const versions = await manager.query<
      { numero: number; publicadoEn: Date }[]
    >(
      'SELECT numero,"publicadoEn" FROM questionnaire_publications WHERE "testId"=$1 ORDER BY numero DESC',
      [test.id],
    );
    return { test, draft, versions };
  }

  create(input: unknown, actor: number) {
    const content = validateDraft(input);
    return this.db.transaction(async (manager) => {
      const test = await manager.save(
        manager.create(Test, {
          tipo: CUSTOM,
          nombre: content.name,
          descripcion: content.description,
          instrucciones: content.instructions,
          tiempo: this.duration(content),
          preguntas: content.questions.length,
          activo: false,
          versionPublicada: null,
        }),
      );
      await this.writeDraft(manager, test, content, actor);
      return this.view(manager, test);
    });
  }

  details(id: number) {
    return this.db.transaction('REPEATABLE READ', async (manager) =>
      this.view(manager, await this.find(manager, id)),
    );
  }

  open(id: number, actor: number) {
    return this.db.transaction(async (manager) => {
      const test = await this.find(manager, id, true);
      const existing = await this.view(manager, test);
      if (existing.draft) return existing;
      const version = await this.readVersion(
        manager,
        id,
        test.versionPublicada ?? 0,
      );
      await this.writeDraft(manager, test, version.contenido, actor);
      return this.view(manager, test);
    });
  }

  save(id: number, revision: string, input: unknown, actor: number) {
    const content = validateDraft(input);
    return this.db.transaction(async (manager) => {
      const test = await this.find(manager, id, true);
      await this.validRevision(manager, id, revision);
      if (test.versionPublicada === null) {
        await manager.update(Test, id, {
          nombre: content.name,
          descripcion: content.description,
          instrucciones: content.instructions,
          preguntas: content.questions.length,
          tiempo: this.duration(content),
        });
      }
      await this.writeDraft(manager, test, content, actor);
      return this.view(manager, await this.find(manager, id));
    });
  }

  publish(id: number, revision: string, actor: number) {
    return this.db.transaction(async (manager) => {
      const test = await this.find(manager, id, true);
      const draft = await this.validRevision(manager, id, revision);
      const content = validateDraft(draft.contenido, true);
      const numero = (test.versionPublicada ?? 0) + 1;
      const hash = createHash('sha256')
        .update(JSON.stringify([CUSTOM, id, numero, content]))
        .digest('hex');
      await manager.query(
        `
        INSERT INTO evaluation_catalogs (version,"testId",instrumento,preguntas) VALUES ($1,$2,$3,$4)
      `,
        [hash, id, CUSTOM, JSON.stringify(content.questions)],
      );
      await manager.query(
        `
        INSERT INTO questionnaire_publications ("testId",numero,"versionCatalogo",contenido,"publicadoPor","publicadoEn",resumen)
        VALUES ($1,$2,$3,$4,$5,clock_timestamp(),'Publicación de cuestionario personalizado')
      `,
        [id, numero, hash, JSON.stringify(content), actor],
      );
      await manager.update(Test, id, {
        nombre: content.name,
        descripcion: content.description,
        instrucciones: content.instructions,
        tiempo: this.duration(content),
        preguntas: content.questions.length,
        versionPublicada: numero,
      });
      await manager.query(
        'DELETE FROM questionnaire_drafts WHERE "testId"=$1',
        [id],
      );
      return this.view(manager, await this.find(manager, id));
    });
  }

  availability(id: number, active: boolean) {
    return this.db.transaction(async (manager) => {
      const test = await this.find(manager, id, true);
      if (test.versionPublicada === null)
        throw new ConflictException(
          'Publica el cuestionario antes de activarlo.',
        );
      await manager.update(Test, id, { activo: active });
      return this.view(manager, { ...test, activo: active });
    });
  }

  async version(id: number, numero: number) {
    await this.find(this.db.manager, id);
    return this.readVersion(this.db.manager, id, numero);
  }

  private duration(content: CustomDraft) {
    return content.durationMinutes === null
      ? 'Sin límite'
      : content.durationMinutes + ' min';
  }

  private async readVersion(
    manager: EntityManager,
    id: number,
    numero: number,
  ) {
    const [version] = await manager.query<
      { numero: number; contenido: CustomDraft }[]
    >(
      'SELECT numero,contenido FROM questionnaire_publications WHERE "testId"=$1 AND numero=$2',
      [id, numero],
    );
    if (!version) throw new NotFoundException('Versión no encontrada.');
    return version;
  }

  private async validRevision(
    manager: EntityManager,
    id: number,
    revision: string,
  ) {
    const [draft] = await manager.query<DraftRow[]>(
      'SELECT revision,contenido FROM questionnaire_drafts WHERE "testId"=$1',
      [id],
    );
    if (!draft || draft.revision !== revision)
      throw new ConflictException(
        'El borrador cambió. Recarga antes de guardar.',
      );
    return draft;
  }

  private writeDraft(
    manager: EntityManager,
    test: Test,
    content: CustomDraft,
    actor: number,
  ) {
    return manager.query(
      `
      INSERT INTO questionnaire_drafts ("testId",revision,"baseVersion",contenido,"actualizadoPor","actualizadoEn")
      VALUES ($1,$2,$3,$4,$5,clock_timestamp())
      ON CONFLICT ("testId") DO UPDATE SET revision=excluded.revision,contenido=excluded.contenido,
        "actualizadoPor"=excluded."actualizadoPor","actualizadoEn"=excluded."actualizadoEn"
    `,
      [
        test.id,
        randomUUID(),
        test.versionPublicada,
        JSON.stringify(content),
        actor,
      ],
    );
  }
}
