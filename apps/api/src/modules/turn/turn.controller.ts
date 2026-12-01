import { Body, Controller, Header, Headers, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiConflictResponse, ApiHeader, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { isUUID } from 'class-validator';
import { apiError } from '../../errors';
import { CurrentUser } from '../auth/auth.guard';
import { AdvanceTurnDto, TurnSummaryDto } from './turn.dto';
import { TurnService } from './turn.service';

@ApiTags('saves')
@ApiBearerAuth()
@Controller('saves/:saveId/turns')
export class TurnController {
  constructor(private readonly turns: TurnService) {}

  @Post('advance')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiHeader({ name: 'Idempotency-Key', required: true, schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({ type: TurnSummaryDto })
  @ApiConflictResponse({ description: 'O jogo foi atualizado ou a chave já foi usada com outros dados.' })
  advance(
    @CurrentUser() ownerId: string,
    @Param('saveId', ParseUUIDPipe) saveId: string,
    @Headers('idempotency-key') key: string | undefined,
    @Body() command: AdvanceTurnDto,
  ) {
    if (typeof key !== 'string' || !isUUID(key, '4')) {
      throw apiError(400, 'INVALID_IDEMPOTENCY_KEY', 'Informe uma chave de confirmação válida.');
    }
    return this.turns.advance(ownerId, saveId, key.toLowerCase(), command);
  }
}
