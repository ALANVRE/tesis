import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GruposService } from './grupos.service';
import { GruposController } from './grupos.controller';
import { Grupo } from './entities/grupo.entity';
import { TestAssignment } from './entities/test-assignment.entity';
import { User } from '../auth/entities/user.entity';
import { Test } from '../tests/entities/test.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Grupo, TestAssignment, User, Test])],
  controllers: [GruposController],
  providers: [GruposService],
  exports: [GruposService],
})
export class GruposModule {}
