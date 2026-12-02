import { Controller, DefaultValuePipe, Get, Header, Param, ParseIntPipe, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { apiError } from '../../errors';
import { PrismaService } from '../../persistence/prisma.service';
import { currentDate, managedClub, SaveAccess } from '../../persistence/save-access';
import { CurrentUser } from '../auth/auth.guard';
import { FacilitiesManagementDto } from '../facilities/facilities.dto';
import { FacilitiesService } from '../facilities/facilities.module';
import { CashProjectionDto } from '../finance/application/cash-projection.dto';
import { CashStatementDto } from '../finance/application/cash-statement.dto';
import { FinanceService } from '../finance/application/finance.service';
import { MarketDto } from '../market/market.dto';
import { MarketService } from '../market/market.module';

@ApiTags('saves')
@ApiBearerAuth()
@Controller('saves/:saveId')
export class ManagementController {
  constructor(private readonly db: PrismaService, private readonly access: SaveAccess, private readonly market: MarketService,
    private readonly facilities: FacilitiesService, private readonly finance: FinanceService) {}

  @Get('market')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: MarketDto })
  readMarket(@CurrentUser() ownerId: string, @Param('saveId', ParseUUIDPipe) saveId: string) {
    return this.db.$transaction(async (tx) => {
      const save = await this.access.get(ownerId, saveId, tx);
      return this.market.view(tx, saveId, managedClub(save).id, currentDate(save), save.revision);
    }, { isolationLevel: 'RepeatableRead' });
  }

  @Get('facilities')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: FacilitiesManagementDto })
  readFacilities(@CurrentUser() ownerId: string, @Param('saveId', ParseUUIDPipe) saveId: string) {
    return this.db.$transaction(async (tx) => {
      const save = await this.access.get(ownerId, saveId, tx);
      return this.facilities.view(tx, saveId, managedClub(save).id, save.revision);
    }, { isolationLevel: 'RepeatableRead' });
  }

  @Get('cash-projection')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: CashProjectionDto })
  readCashProjection(@CurrentUser() ownerId: string, @Param('saveId', ParseUUIDPipe) saveId: string) {
    return this.db.$transaction(async (tx) => {
      const save = await this.access.get(ownerId, saveId, tx);
      return this.finance.projection(tx, saveId, managedClub(save).id);
    }, { isolationLevel: 'RepeatableRead' });
  }

  @Get('cash-statement')
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'page', type: Number, required: false })
  @ApiOkResponse({ type: CashStatementDto })
  readCashStatement(@CurrentUser() ownerId: string, @Param('saveId', ParseUUIDPipe) saveId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number) {
    if (page < 1 || !Number.isSafeInteger(page)) {
      throw apiError(400, 'INVALID_STATEMENT_PAGE', 'Informe uma página válida para o extrato.');
    }
    return this.db.$transaction(async (tx) => {
      const save = await this.access.get(ownerId, saveId, tx);
      return this.finance.cashStatement(tx, saveId, managedClub(save).id, page);
    }, { isolationLevel: 'RepeatableRead' });
  }
}
