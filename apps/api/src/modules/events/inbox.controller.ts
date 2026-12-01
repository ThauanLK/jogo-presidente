import { Controller, DefaultValuePipe, Get, Header, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { apiError } from '../../errors';
import { CurrentUser } from '../auth/auth.guard';
import { EventsService } from './events.module';
import { InboxDto, messageCategories, ReadMessageDto, type MessageCategory } from './inbox.dto';

@ApiTags('saves')
@ApiBearerAuth()
@Controller('saves/:saveId/inbox')
export class InboxController {
  constructor(private readonly events: EventsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'category', enum: messageCategories, required: false })
  @ApiQuery({ name: 'page', type: Number, required: false })
  @ApiOkResponse({ type: InboxDto })
  list(
    @CurrentUser() ownerId: string,
    @Param('saveId', ParseUUIDPipe) saveId: string,
    @Query('category') category: MessageCategory | undefined,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  ) {
    if ((category !== undefined && !messageCategories.includes(category)) || page < 1 || !Number.isSafeInteger(page)) {
      throw apiError(400, 'INVALID_INBOX_FILTER', 'Revise o filtro da Caixa de Entrada.');
    }
    return this.events.inbox(ownerId, saveId, category, page);
  }

  @Post(':messageId/read')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: ReadMessageDto })
  markRead(@CurrentUser() ownerId: string, @Param('saveId', ParseUUIDPipe) saveId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string) {
    return this.events.markRead(ownerId, saveId, messageId);
  }
}
