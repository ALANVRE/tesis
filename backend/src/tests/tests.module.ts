import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TestsService } from './tests.service';
import { TestsController } from './tests.controller';
import { Test } from './entities/test.entity';
import { TestAssignment } from '../grupos/entities/test-assignment.entity';
import { Pregunta } from '../preguntas/entities/pregunta.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Test, TestAssignment, Pregunta])],
  controllers: [TestsController],
  providers: [TestsService],
  exports: [TestsService],
})
export class TestsModule {}
