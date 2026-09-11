import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Pregunta } from './entities/pregunta.entity';
import { CreatePreguntaDto } from './dto/create-pregunta.dto';
import { UpdatePreguntaDto } from './dto/update-pregunta.dto';

@Injectable()
export class PreguntasService {
  private readonly logger = new Logger(PreguntasService.name);

  constructor(
    @InjectRepository(Pregunta)
    private preguntasRepository: Repository<Pregunta>,
  ) {}

  async create(createDto: CreatePreguntaDto) {
    const count = await this.preguntasRepository.count({ where: { testId: createDto.testId } });
    const pregunta = this.preguntasRepository.create({
      ...createDto,
      orden: createDto.orden ?? count,
    });
    return this.preguntasRepository.save(pregunta);
  }

  async findByTest(testId: number) {
    return this.preguntasRepository.find({
      where: { testId },
      order: { orden: 'ASC', id: 'ASC' },
    });
  }

  async findOne(id: number) {
    const pregunta = await this.preguntasRepository.findOne({ where: { id } });
    if (!pregunta) throw new NotFoundException(`La pregunta con ID ${id} no existe`);
    return pregunta;
  }

  async update(id: number, updateDto: UpdatePreguntaDto) {
    const pregunta = await this.findOne(id);
    Object.assign(pregunta, updateDto);
    return this.preguntasRepository.save(pregunta);
  }

  async remove(id: number) {
    const pregunta = await this.findOne(id);
    await this.preguntasRepository.remove(pregunta);
    await this.reorder(pregunta.testId);
    return { deleted: true };
  }

  async removeAllByTest(testId: number) {
    const preguntas = await this.findByTest(testId);
    await this.preguntasRepository.remove(preguntas);
    return { deleted: preguntas.length };
  }

  async countByTest(testId: number) {
    return this.preguntasRepository.count({ where: { testId } });
  }

  async bulkCreate(dtos: CreatePreguntaDto[]) {
    const entities = dtos.map((dto, i) =>
      this.preguntasRepository.create({ ...dto, orden: dto.orden ?? i }),
    );
    return this.preguntasRepository.save(entities);
  }

  async moveUp(id: number) {
    const pregunta = await this.findOne(id);
    if (pregunta.orden <= 0) return pregunta;

    const anterior = await this.preguntasRepository.findOne({
      where: { testId: pregunta.testId, orden: pregunta.orden - 1 },
    });
    if (!anterior) return pregunta;

    const tempOrden = pregunta.orden;
    pregunta.orden = anterior.orden;
    anterior.orden = tempOrden;

    await this.preguntasRepository.save([pregunta, anterior]);
    return pregunta;
  }

  async moveDown(id: number) {
    const pregunta = await this.findOne(id);
    const maxOrden = await this.preguntasRepository.count({ where: { testId: pregunta.testId } });
    if (pregunta.orden >= maxOrden - 1) return pregunta;

    const siguiente = await this.preguntasRepository.findOne({
      where: { testId: pregunta.testId, orden: pregunta.orden + 1 },
    });
    if (!siguiente) return pregunta;

    const tempOrden = pregunta.orden;
    pregunta.orden = siguiente.orden;
    siguiente.orden = tempOrden;

    await this.preguntasRepository.save([pregunta, siguiente]);
    return pregunta;
  }

  private async reorder(testId: number) {
    const preguntas = await this.findByTest(testId);
    for (let i = 0; i < preguntas.length; i++) {
      preguntas[i].orden = i;
    }
    await this.preguntasRepository.save(preguntas);
  }
}
