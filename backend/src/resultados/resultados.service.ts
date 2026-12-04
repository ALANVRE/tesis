import { BadRequestException, Injectable } from '@nestjs/common';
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

  private readonly AREAS_CHASIDE: Record<string, string> = {
    C: 'Administrativas y Contables',
    H: 'Humanísticas y Sociales',
    A: 'Artísticas',
    S: 'Medicina y Ciencias de la Salud',
    I: 'Ingenierías y Computación',
    D: 'Defensa y Seguridad',
    E: 'Ciencias Exactas y Agrarias',
  };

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

    const optionsById = new Map(
      preguntas.map((question) => [String(question.id), question.opciones]),
    );
    for (const [id, answer] of Object.entries(createResultadoDto.respuestas)) {
      if (
        typeof answer !== 'string' ||
        !optionsById.get(id)?.includes(answer)
      ) {
        throw new BadRequestException(
          'Respuesta inválida para esta evaluación',
        );
      }
    }

    let perfilCalculado: unknown = null;

    if (createResultadoDto.tipo === 'GHQ28') {
      perfilCalculado = this.calcularGHQ28(
        createResultadoDto.respuestas,
        preguntas,
      );
    } else {
      perfilCalculado = this.calcularCHASIDE(
        createResultadoDto.respuestas,
        preguntas,
      );
    }

    const nuevoResultado = this.resultadosRepository.create({
      estudiante: createResultadoDto.estudiante,
      testId: createResultadoDto.testId,
      testNombre: createResultadoDto.testNombre,
      respuestas: createResultadoDto.respuestas,
      perfilVocacional: perfilCalculado,
      tipo: createResultadoDto.tipo ?? 'CHASIDE',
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

  private calcularCHASIDE(respuestas: Record<string, string>, preguntas: Pregunta[]) {
    const puntuaciones: Record<
      string,
      { intereses: number; aptitudes: number }
    > = {
      C: { intereses: 0, aptitudes: 0 },
      H: { intereses: 0, aptitudes: 0 },
      A: { intereses: 0, aptitudes: 0 },
      S: { intereses: 0, aptitudes: 0 },
      I: { intereses: 0, aptitudes: 0 },
      D: { intereses: 0, aptitudes: 0 },
      E: { intereses: 0, aptitudes: 0 },
    };

    for (const [idPregunta, respuesta] of Object.entries(respuestas)) {
      if (respuesta === 'Sí') {
        const pregunta = preguntas.find((p) => p.id === Number(idPregunta));
        if (pregunta) {
          if (pregunta.tipo === 'Interes') {
            puntuaciones[pregunta.area].intereses += 1;
          } else if (pregunta.tipo === 'Aptitud') {
            puntuaciones[pregunta.area].aptitudes += 1;
          }
        }
      }
    }

    const perfilOrdenado = Object.keys(puntuaciones).map((area) => {
      const intereses = puntuaciones[area].intereses;
      const aptitudes = puntuaciones[area].aptitudes;
      return {
        letra: area,
        areaNombre: this.AREAS_CHASIDE[area],
        puntosInteres: intereses,
        puntosAptitud: aptitudes,
        puntuacionTotal: intereses + aptitudes,
      };
    });

    perfilOrdenado.sort((a, b) => b.puntuacionTotal - a.puntuacionTotal);
    return perfilOrdenado;
  }

  private calcularGHQ28(respuestas: Record<string, string>, preguntas: Pregunta[]) {
    const puntuaciones: Record<string, number> = {
      psicosomaticos: 0,
      ansiedad: 0,
      disfuncion_social: 0,
      depresion: 0,
    };

    for (const [idPregunta, respuesta] of Object.entries(respuestas)) {
      const pregunta = preguntas.find((p) => p.id === Number(idPregunta));
      if (pregunta) {
        const idx = pregunta.opciones.indexOf(respuesta);
        if (idx >= 2) {
          puntuaciones[pregunta.area] += 1;
        }
      }
    }

    const total = Object.values(puntuaciones).reduce((a, b) => a + b, 0);

    return {
      psicosomaticos: puntuaciones.psicosomaticos,
      ansiedad: puntuaciones.ansiedad,
      disfuncionSocial: puntuaciones.disfuncion_social,
      depresion: puntuaciones.depresion,
      total,
    };
  }
}
