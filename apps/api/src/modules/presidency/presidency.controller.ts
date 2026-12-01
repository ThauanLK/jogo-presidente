import { Body, Controller, Get, Header, Headers, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiConflictResponse, ApiHeader, ApiOkResponse, ApiTags, ApiUnprocessableEntityResponse } from '@nestjs/swagger';
import { isUUID } from 'class-validator';
import { apiError } from '../../errors';
import { CurrentUser } from '../auth/auth.guard';
import { DecisionSummaryDto, PresidencyDto, PresidentialCommandDto } from './presidency.dto';
import { PresidencyService } from './presidency.service';

@ApiTags('saves')
@ApiBearerAuth()
@Controller('saves/:saveId')
export class PresidencyController {
  constructor(private readonly presidency: PresidencyService) {}

  @Get('presidency')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: PresidencyDto })
  read(@CurrentUser() ownerId: string, @Param('saveId', ParseUUIDPipe) saveId: string) {
    return this.presidency.read(ownerId, saveId);
  }

  @Post('decisions')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiHeader({ name: 'Idempotency-Key', required: true, schema: { type: 'string', format: 'uuid' } })
  @ApiOkResponse({ type: DecisionSummaryDto })
  @ApiConflictResponse({ description: 'A revisão, a chave ou o estado do evento mudou.' })
  @ApiUnprocessableEntityResponse({ description: 'A decisão não pode ser aplicada ao estado atual do clube.' })
  decide(
    @CurrentUser() ownerId: string,
    @Param('saveId', ParseUUIDPipe) saveId: string,
    @Headers('idempotency-key') key: string | undefined,
    @Body() command: PresidentialCommandDto,
  ) {
    if (typeof key !== 'string' || !isUUID(key, '4')) {
      throw apiError(400, 'INVALID_IDEMPOTENCY_KEY', 'Informe uma chave de confirmação válida.');
    }
    return this.presidency.execute(ownerId, saveId, key.toLowerCase(), command);
  }
}
