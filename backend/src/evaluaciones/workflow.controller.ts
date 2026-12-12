import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { User } from '../auth/entities/user.entity';
import { requireWorkflow } from './model';
import { EvaluationWorkflow } from './workflow.service';

class StartDto {
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  testId: number;
}
class RevisionDto {
  @IsInt()
  @Min(0)
  @Max(2_147_483_646)
  revision: number;
}
class SaveDto extends RevisionDto {
  @IsUUID('4')
  operacionId: string;
  @IsObject()
  cambios: Record<string, unknown>;
  @IsString()
  @Length(1, 36)
  ultimaPregunta: string;
}
class RetryDto {
  @IsString()
  @Matches(/\S/u)
  @Length(1, 500)
  motivo: string;
}
class ResolveDto {
  @IsUUID('4')
  intentoId: string;
}
class TrackingDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) estudianteId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) grupoId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) testId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page?: number;
  @IsOptional()
  @IsIn(['pendiente', 'en_progreso', 'finalizado', 'agotado', 'conflicto'])
  estado?: string;
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  desde?: string;
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  hasta?: string;
}

@Controller('evaluaciones')
export class WorkflowController {
  constructor(private readonly flow: EvaluationWorkflow) {}

  @Roles(['student'])
  @Get('disponibles')
  available(@CurrentUser() user: User) {
    requireWorkflow();
    return this.flow.available(user);
  }

  @Roles(['student'])
  @Post('intentos')
  start(@CurrentUser() user: User, @Body() dto: StartDto) {
    requireWorkflow();
    return this.flow.start(dto.testId, user);
  }

  @Roles(['student'])
  @Get('intentos/:id/progreso')
  get(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    requireWorkflow();
    return this.flow.read(id, user);
  }

  @Roles(['student'])
  @Put('intentos/:id/progreso')
  save(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveDto,
  ) {
    requireWorkflow();
    return this.flow.save(id, user, dto);
  }

  @Roles(['student'])
  @Post('intentos/:id/finalizar')
  finish(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RevisionDto,
  ) {
    requireWorkflow();
    return this.flow.finish(id, user, dto.revision);
  }

  @Roles(['admin'])
  @Get('seguimiento')
  tracking(@Query() query: TrackingDto) {
    requireWorkflow();
    return this.flow.tracking(query);
  }

  @Roles(['admin'])
  @Get('seguimiento/:estudianteId/:testId/intentos')
  history(
    @Param('estudianteId', ParseIntPipe) studentId: number,
    @Param('testId', ParseIntPipe) testId: number,
  ) {
    requireWorkflow();
    return this.flow.history(studentId, testId);
  }

  @Roles(['admin'])
  @Post('seguimiento/:estudianteId/:testId/autorizar')
  authorize(
    @Param('estudianteId', ParseIntPipe) studentId: number,
    @Param('testId', ParseIntPipe) testId: number,
    @Body() dto: RetryDto,
    @CurrentUser() user: User,
  ) {
    requireWorkflow();
    return this.flow.authorize(studentId, testId, user.id, dto.motivo.trim());
  }

  @Roles(['admin'])
  @Post('seguimiento/:estudianteId/:testId/resolver')
  resolve(
    @Param('estudianteId', ParseIntPipe) studentId: number,
    @Param('testId', ParseIntPipe) testId: number,
    @Body() dto: ResolveDto,
  ) {
    requireWorkflow();
    return this.flow.resolve(studentId, testId, dto.intentoId);
  }
}
