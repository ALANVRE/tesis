import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  Like,
  Between,
  MoreThanOrEqual,
  LessThanOrEqual,
} from 'typeorm';
import { Resultado } from './entities/resultado.entity';
import { CreateResultadoDto } from './dto/create-resultado.dto';
import { Pregunta } from '../preguntas/entities/pregunta.entity';
import {
  calculateResult,
  EvaluationError,
  prepareCatalog,
} from './evaluation-engine';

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
    @InjectRepository(Pregunta)
    private preguntasRepository: Repository<Pregunta>,
  ) {}

  async create(
    createResultadoDto: CreateResultadoDto & {
      estudiante: string;
      testNombre: string;
      tipo: string;
    },
  ) {
    const preguntas = await this.preguntasRepository.find({
      where: { testId: createResultadoDto.testId },
    });

    let perfilCalculado: ReturnType<typeof calculateResult>;
    try {
      const catalog = prepareCatalog(
        createResultadoDto.testId,
        createResultadoDto.tipo,
        preguntas,
      );
      perfilCalculado = calculateResult(
        catalog,
        createResultadoDto.versionCatalogo,
        createResultadoDto.respuestas,
      );
    } catch (error) {
      if (!(error instanceof EvaluationError)) throw error;
      if (error.kind === 'answers')
        throw new BadRequestException(error.message);
      throw new ConflictException(error.message);
    }

    const nuevoResultado = this.resultadosRepository.create({
      estudiante: createResultadoDto.estudiante,
      testId: createResultadoDto.testId,
      testNombre: createResultadoDto.testNombre,
      respuestas: createResultadoDto.respuestas,
      perfilVocacional: perfilCalculado,
      tipo: createResultadoDto.tipo,
    });

    return this.resultadosRepository.save(nuevoResultado);
  }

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
      order: { fechaFinalizacion: 'DESC' },
      skip,
      take: limit,
    });

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
