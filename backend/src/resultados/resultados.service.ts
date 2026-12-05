import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  Like,
  Between,
  MoreThanOrEqual,
  LessThanOrEqual,
} from 'typeorm';
import { Resultado } from './entities/resultado.entity';
interface PaginatedQuery {
  page?: number;
  limit?: number;
  tipo?: string;
  search?: string;
  fechaInicio?: string;
  fechaFin?: string;
}

@Injectable()
export class ResultadosService {
  constructor(
    @InjectRepository(Resultado)
    private resultadosRepository: Repository<Resultado>,
  ) {}

  async findAllPaginated(query: PaginatedQuery) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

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

    const [data, total] = await this.resultadosRepository.findAndCount({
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
        tipo: true,
        fechaFinalizacion: true,
        intento: { id: true, versionPublicada: true },
      },
      skip,
      take: limit,
    });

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
