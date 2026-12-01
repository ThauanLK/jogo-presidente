import { Controller, Get, Header, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiParam, ApiTags } from '@nestjs/swagger';
import { apiError } from '../../errors';
import { managedClub, SaveAccess } from '../../persistence/save-access';
import { CurrentUser } from '../auth/auth.guard';
import { CalendarService } from '../calendar/calendar.module';
import { ClubService } from '../club/club.module';
import { CompetitionsService } from '../competitions/competitions.module';
import { EventsService } from '../events/events.module';
import { FacilitiesService } from '../facilities/facilities.module';
import { FinanceService } from '../finance/application/finance.service';
import { MarketService } from '../market/market.module';
import { StakeholdersService } from '../stakeholders/stakeholders.module';
import { OverviewItemDto } from './saves.dto';

@ApiTags('saves')
@ApiBearerAuth()
@Controller('saves/:saveId/overview')
export class OverviewController {
  constructor(
    private readonly access: SaveAccess,
    private readonly finance: FinanceService,
    private readonly club: ClubService,
    private readonly market: MarketService,
    private readonly facilities: FacilitiesService,
    private readonly competitions: CompetitionsService,
    private readonly stakeholders: StakeholdersService,
    private readonly events: EventsService,
    private readonly calendar: CalendarService,
  ) {}

  @Get(':area')
  @Header('Cache-Control', 'private, no-store')
  @ApiParam({ name: 'area', enum: ['financas', 'clube', 'mercado', 'instalacoes', 'competicoes', 'bastidores', 'eventos', 'calendario'] })
  @ApiOkResponse({ type: OverviewItemDto, isArray: true })
  async read(
    @CurrentUser() ownerId: string,
    @Param('saveId', ParseUUIDPipe) saveId: string,
    @Param('area') area: string,
  ) {
    const clubId = managedClub(await this.access.get(ownerId, saveId)).id;

    switch (area) {
      case 'financas': return this.finance.overview(saveId, clubId);
      case 'clube': return this.club.overview(saveId, clubId);
      case 'mercado': return this.market.overview(saveId, clubId);
      case 'instalacoes': return this.facilities.overview(saveId, clubId);
      case 'competicoes': return this.competitions.overview(saveId, clubId);
      case 'bastidores': return this.stakeholders.overview(saveId, clubId);
      case 'eventos': return this.events.overview(saveId);
      case 'calendario': return this.calendar.overview(saveId, clubId);
      default: throw apiError(404, 'AREA_NOT_FOUND', 'Área do clube não encontrada.');
    }
  }
}
