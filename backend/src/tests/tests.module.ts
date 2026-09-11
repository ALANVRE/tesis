import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TestsService } from './tests.service';
import { TestsController } from './tests.controller';
import { Test } from './entities/test.entity';
import { TestAssignment } from '../grupos/entities/test-assignment.entity';
import { User } from '../auth/entities/user.entity';
import { Pregunta } from '../preguntas/entities/pregunta.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Test, TestAssignment, User, Pregunta]),
  ],
  controllers: [TestsController],
  providers: [TestsService],
})
export class TestsModule {}
