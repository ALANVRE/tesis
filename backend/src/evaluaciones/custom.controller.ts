import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { IsBoolean, IsObject, IsUUID } from 'class-validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { User } from '../auth/entities/user.entity';
import { CustomQuestionnaires } from './custom.service';
import { requireWorkflow } from './model';

class ContentDto {
  @IsObject()
  contenido: Record<string, unknown>;
}
class RevisionDto {
  @IsUUID('4')
  revision: string;
}
class SaveDto extends RevisionDto {
  @IsObject()
  contenido: Record<string, unknown>;
}
class AvailabilityDto {
  @IsBoolean()
  activo: boolean;
}

@Controller('tests/personalizados')
@Roles(['admin'])
export class CustomQuestionnairesController {
  constructor(private readonly service: CustomQuestionnaires) {}

  @Post()
  create(@Body() dto: ContentDto, @CurrentUser() user: User) {
    requireWorkflow();
    return this.service.create(dto.contenido, user.id);
  }

  @Get(':id')
  details(@Param('id', ParseIntPipe) id: number) {
    requireWorkflow();
    return this.service.details(id);
  }

  @Post(':id/borrador')
  open(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    requireWorkflow();
    return this.service.open(id, user.id);
  }

  @Put(':id/borrador')
  save(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SaveDto,
    @CurrentUser() user: User,
  ) {
    requireWorkflow();
    return this.service.save(id, dto.revision, dto.contenido, user.id);
  }

  @Post(':id/publicar')
  publish(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RevisionDto,
    @CurrentUser() user: User,
  ) {
    requireWorkflow();
    return this.service.publish(id, dto.revision, user.id);
  }

  @Patch(':id/disponibilidad')
  availability(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AvailabilityDto,
  ) {
    requireWorkflow();
    return this.service.availability(id, dto.activo);
  }

  @Get(':id/versiones/:numero')
  version(
    @Param('id', ParseIntPipe) id: number,
    @Param('numero', ParseIntPipe) numero: number,
  ) {
    requireWorkflow();
    return this.service.version(id, numero);
  }
}
