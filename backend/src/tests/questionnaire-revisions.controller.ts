import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { User } from '../auth/entities/user.entity';
import { DraftRevisionDto, SaveDraftDto } from './dto/questionnaire-draft.dto';
import { QuestionnaireRevisionsService } from './questionnaire-revisions.service';

@Controller('tests/:id/edicion')
@Roles(['admin'])
export class QuestionnaireRevisionsController {
  constructor(private readonly editions: QuestionnaireRevisionsService) {}

  @Get()
  view(@Param('id', ParseIntPipe) id: number) {
    return this.editions.view(id);
  }

  @Post('borrador')
  open(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User) {
    return this.editions.open(id, user.id);
  }

  @Put('borrador')
  save(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: SaveDraftDto,
    @CurrentUser() user: User,
  ) {
    return this.editions.save(id, body, user.id);
  }

  @Post('publicar')
  publish(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: DraftRevisionDto,
    @CurrentUser() user: User,
  ) {
    return this.editions.publish(id, body.revision, user.id);
  }

  @Get('versiones/:numero')
  history(
    @Param('id', ParseIntPipe) id: number,
    @Param('numero', ParseIntPipe) number: number,
  ) {
    return this.editions.detailVersion(id, number);
  }
}
