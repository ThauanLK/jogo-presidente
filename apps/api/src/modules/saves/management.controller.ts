import { Controller, DefaultValuePipe, Get, Header, Param, ParseIntPipe, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { apiError } from '../../errors';
import { PrismaService } from '../../persistence/prisma.service';
import { currentDate, managedClub, SaveAccess } from '../../persistence/save-access';
import { CurrentUser } from '../auth/auth.guard';
import { CareerClubDto } from '../club/career.dto';
import { ClubService } from '../club/club.module';
import { FacilitiesManagementDto } from '../facilities/facilities.dto';
import { FacilitiesService } from '../facilities/facilities.module';
import { CashProjectionDto } from '../finance/application/cash-projection.dto';
import { CashStatementDto } from '../finance/application/cash-statement.dto';
import { FinanceService } from '../finance/application/finance.service';
import { CommercialManagementDto } from '../finance/application/commercial.dto';
import { CommercialService } from '../finance/application/commercial';
import { EconomyDto } from '../finance/application/economy.dto';
import { MarketDto } from '../market/market.dto';
import { MarketService } from '../market/market.module';

@ApiTags('saves')
@ApiBearerAuth()
@Controller('saves/:saveId')
export class ManagementController {
  constructor(private readonly db: PrismaService, private readonly access: SaveAccess, private readonly market: MarketService,
    private readonly facilities: FacilitiesService, private readonly finance: FinanceService,
    private readonly club: ClubService, private readonly commercial: CommercialService) {}

  @Get('career-club')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: CareerClubDto })
  readCareerClub(@CurrentUser() ownerId: string, @Param('saveId', ParseUUIDPipe) saveId: string): Promise<CareerClubDto> {
    return this.db.$transaction(async (tx) => {
      const save = await this.access.get(ownerId, saveId, tx);
      return { revision: save.revision, players: await this.club.career(tx, saveId, managedClub(save).id, currentDate(save)) };
    }, { isolationLevel: 'RepeatableRead' });
  }

  @Get('commercial')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: CommercialManagementDto })
  readCommercial(@CurrentUser() ownerId: string, @Param('saveId', ParseUUIDPipe) saveId: string): Promise<CommercialManagementDto> {
    return this.db.$transaction(async (tx) => {
      const save = await this.access.get(ownerId, saveId, tx);
      return { revision: save.revision, ...await this.commercial.view(tx, saveId, managedClub(save).id, currentDate(save)) };
    }, { isolationLevel: 'RepeatableRead' });
  }

  @Get('market')
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'page', type: Number, required: false })
  @ApiQuery({ name: 'section', type: String, required: false })
  @ApiQuery({ name: 'q', type: String, required: false })
  @ApiOkResponse({ type: MarketDto })
  readMarket(@CurrentUser() ownerId: string, @Param('saveId', ParseUUIDPipe) saveId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1, @Query('q') query?: string, @Query('section') section?: string) {
    if (!Number.isSafeInteger(page) || page < 1 || (query !== undefined && typeof query !== 'string')) {
      throw apiError(400, 'INVALID_MARKET_FILTER', 'Revise os filtros do Mercado.');
    }
    return this.db.$transaction(async (tx) => {
      const save = await this.access.get(ownerId, saveId, tx);
      return this.market.view(tx, saveId, managedClub(save).id, currentDate(save), save.revision, { page, section, search: query?.trim().slice(0, 80) ?? '' });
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

  @Get('economy')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: EconomyDto })
  readEconomy(@CurrentUser() ownerId: string, @Param('saveId', ParseUUIDPipe) saveId: string): Promise<EconomyDto> {
    return this.db.$transaction(async (tx) => {
      const save = await this.access.get(ownerId, saveId, tx);
      return this.finance.economy(tx, saveId, managedClub(save).id, currentDate(save).getUTCFullYear());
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
