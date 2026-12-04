import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { Test } from './entities/test.entity';
import { CreateTestDto } from './dto/create-test.dto';
import { UpdateTestDto } from './dto/update-test.dto';
import { TestAssignment } from '../grupos/entities/test-assignment.entity';
import { User } from '../auth/entities/user.entity';
import { Pregunta } from '../preguntas/entities/pregunta.entity';

@Injectable()
export class TestsService implements OnModuleInit {
  private readonly logger = new Logger(TestsService.name);

  constructor(
    @InjectRepository(Test)
    private testsRepository: Repository<Test>,
    @InjectRepository(TestAssignment)
    private assignmentsRepository: Repository<TestAssignment>,
    @InjectRepository(Pregunta)
    private preguntasRepository: Repository<Pregunta>,
  ) {}

  async onModuleInit() {
    try {
      await this.seedTests();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Error fatal en onModuleInit: ${msg}`);
    }
  }

  private async seedTests() {
    const testsBase = [
      {
        nombre: 'Test de Orientación Vocacional',
        descripcion:
          'Evaluación vocacional CHASIDE — 98 preguntas para identificar el área profesional más afín al perfil del estudiante.',
        activo: true,
        tiempo: '30 min',
        preguntas: 98,
        tipo: 'CHASIDE',
      },
      {
        nombre: 'Cuestionario de Salud General',
        descripcion:
          'Evaluación GHQ-28 de salud mental — 28 preguntas distribuidas en 4 subescalas: síntomas psicosomáticos, ansiedad, disfunción social y depresión.',
        activo: true,
        tiempo: '15 min',
        preguntas: 28,
        tipo: 'GHQ28',
      },
    ];

    for (const testData of testsBase) {
      try {
        const existente = await this.testsRepository.findOne({
          where: { nombre: testData.nombre },
        });
        let test: Test;
        if (existente) {
          test = await this.testsRepository.save({ ...existente, ...testData });
        } else {
          test = await this.testsRepository.save(testData);
        }
        this.logger.log(`Test "${test.nombre}" verificado (id=${test.id})`);

        try {
          const count = await this.preguntasRepository.count({ where: { testId: test.id } });
          if (count === 0) {
            await this.seedPreguntas(test.id, testData.tipo);
          } else {
            this.logger.log(`Test "${test.nombre}" ya tiene ${count} preguntas en BD`);
          }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          this.logger.error(`Error al verificar/sembrar preguntas para "${test.nombre}": ${msg}`);
          this.logger.warn('La app continuará sin preguntas en BD. Los estudiantes podrían no ver tests.');
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.error(`Error al crear/actualizar test "${testData.nombre}": ${msg}`);
      }
    }
  }

  private async seedPreguntas(testId: number, tipo: string) {
    const srcDir = path.resolve(__dirname, '../../src/resultados/data');
    const jsonFile = tipo === 'CHASIDE' ? 'chaside_questions.json' : 'ghq28_questions.json';
    const filePath = path.join(srcDir, jsonFile);

    this.logger.log(`Buscando JSON en: ${filePath}`);
    this.logger.log(`__dirname = ${__dirname}`);
    this.logger.log(`¿Existe archivo? ${fs.existsSync(filePath)}`);

    if (!fs.existsSync(filePath)) {
      this.logger.error(`Archivo JSON no encontrado: ${filePath}`);
      return;
    }

    const raw = fs.readFileSync(filePath, 'utf-8');
    const data = JSON.parse(raw) as Array<{
      id: number; texto: string; opciones: string[]; area: string; tipo: string;
    }>;

    this.logger.log(`Leyendo ${data.length} preguntas desde ${jsonFile}`);

    const entities = data.map((p, i) =>
      this.preguntasRepository.create({
        testId,
        texto: p.texto,
        opciones: p.opciones,
        area: p.area,
        tipo: p.tipo,
        orden: i + 1,
      }),
    );
    await this.preguntasRepository.save(entities);
    this.logger.log(`Seed ${tipo}: ${entities.length} preguntas insertadas para test ${testId}`);
  }

  create(createTestDto: CreateTestDto) {
    const nuevoTest = this.testsRepository.create(createTestDto);
    return this.testsRepository.save(nuevoTest);
  }

  findAll() {
    return this.testsRepository.find({ order: { id: 'ASC' } });
  }

  async findAvailable(student: Pick<User, 'id' | 'grupoId'>) {
    const order = { id: 'ASC' } as const;
    const assignments = await this.assignmentsRepository.find({
      where: [
        { estudianteId: student.id },
        ...(student.grupoId ? [{ grupoId: student.grupoId }] : []),
      ],
    });
    const testIds = [
      ...new Set(assignments.map((assignment) => assignment.testId)),
    ];
    if (testIds.length === 0) return [];
    return this.testsRepository.find({
      where: { id: In(testIds), activo: true },
      order,
    });
  }

  async assertStudentAccess(id: number, student: Pick<User, 'id' | 'grupoId'>) {
    const test = (await this.findAvailable(student)).find(
      (item) => item.id === id,
    );
    if (!test) throw new ForbiddenException('Evaluación no disponible');
    return test;
  }

  async findOne(id: number) {
    const test = await this.testsRepository.findOne({ where: { id } });
    if (!test) {
      throw new NotFoundException(`El test con ID ${id} no existe`);
    }
    return test;
  }

  async update(id: number, updateTestDto: UpdateTestDto) {
    const test = await this.findOne(id);
    Object.assign(test, updateTestDto);
    return this.testsRepository.save(test);
  }

  async remove(id: number) {
    const test = await this.findOne(id);
    return this.testsRepository.remove(test);
  }

  async toggleActivo(id: number) {
    const test = await this.findOne(id);
    test.activo = !test.activo;
    return this.testsRepository.save(test);
  }

  async findPreguntas(id: number) {
    await this.findOne(id);
    return this.preguntasRepository.find({
      where: { testId: id },
      order: { orden: 'ASC', id: 'ASC' },
    });
  }

  async countPreguntas(testId: number) {
    return this.preguntasRepository.count({ where: { testId } });
  }

  async updatePreguntasCount(testId: number) {
    const count = await this.countPreguntas(testId);
    const test = await this.findOne(testId);
    test.preguntas = count;
    await this.testsRepository.save(test);
    return count;
  }
}
