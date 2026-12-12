import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  Like,
  Between,
  MoreThanOrEqual,
  LessThanOrEqual,
} from 'typeorm';
import type { FindOptionsWhere } from 'typeorm';
import { Resultado } from './entities/resultado.entity';
import type { ResultadosQueryDto } from './dto/resultados-query.dto';

@Injectable()
export class ResultadosService {
  constructor(
    @InjectRepository(Resultado)
    private resultadosRepository: Repository<Resultado>,
  ) {}

  async findAllPaginated(query: ResultadosQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const skip = (page - 1) * limit;

    const where: FindOptionsWhere<Resultado> = {};

    if (query.tipo) {
      where.tipo = query.tipo;
    }

    if (query.search) {
      where.estudiante = Like(`%${query.search}%`);
    }

    if (query.fechaInicio && query.fechaFin) {
      where.fechaFinalizacion = Between(
        new Date(query.fechaInicio),
        new Date(query.fechaFin + 'T23:59:59.999Z'),
      );
    } else if (query.fechaInicio) {
      where.fechaFinalizacion = MoreThanOrEqual(new Date(query.fechaInicio));
    } else if (query.fechaFin) {
      where.fechaFinalizacion = LessThanOrEqual(
        new Date(query.fechaFin + 'T23:59:59.999Z'),
      );
    }

    const pageQuery = this.resultadosRepository
      .createQueryBuilder('resultado')
      .setFindOptions({
        where,
        order: { fechaFinalizacion: 'DESC', id: 'DESC' },
        relations: { intento: true },
        select: {
          id: true,
          estudiante: true,
          testId: true,
          attemptId: true,
          testNombre: true,
          perfilVocacional: true,
          resumenPersonalizado: true,
          tipo: true,
          fechaFinalizacion: true,
          intento: { id: true, versionPublicada: true },
        },
      });
    // A result joins at most one attempt, so the SQL limit is safe without a distinct-ID pass.
    const data = await pageQuery.offset(skip).limit(limit).getMany();
    const total = await this.resultadosRepository.count({ where });

    return {
      data: data.map(({ intento, ...result }) => ({
        ...result,
        versionPublicada: intento?.versionPublicada ?? null,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
