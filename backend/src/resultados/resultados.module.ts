import { TestsModule } from '../tests/tests.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ResultadosService } from './resultados.service';
import { ResultadosController } from './resultados.controller';
import { Resultado } from './entities/resultado.entity';
import { Pregunta } from '../preguntas/entities/pregunta.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Resultado, Pregunta]), TestsModule],
  controllers: [ResultadosController],
  providers: [ResultadosService],
})
export class ResultadosModule {}
