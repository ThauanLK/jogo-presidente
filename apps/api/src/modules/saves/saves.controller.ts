import { Body, Controller, Get, Header, Param, ParseIntPipe, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/auth.guard';
import { LeagueDto } from '../competitions/competitions.dto';
import { CreateSaveDto, DashboardDto, SaveSummaryDto } from './saves.dto';
import { SavesService } from './saves.service';

@ApiTags('saves')
@ApiBearerAuth()
@Controller('saves')
export class SavesController {
  constructor(private readonly saves: SavesService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: SaveSummaryDto, isArray: true })
  list(@CurrentUser() ownerId: string) {
    return this.saves.list(ownerId);
  }

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @ApiCreatedResponse({ type: SaveSummaryDto })
  create(@CurrentUser() ownerId: string, @Body() body: CreateSaveDto) {
    return this.saves.create(ownerId, body.name);
  }

  @Get(':saveId/dashboard')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: DashboardDto })
  dashboard(@CurrentUser() ownerId: string, @Param('saveId', ParseUUIDPipe) saveId: string) {
    return this.saves.dashboard(ownerId, saveId);
  }

  @Get(':saveId/competitions')
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'season', type: Number, required: false })
  @ApiOkResponse({ type: LeagueDto, isArray: true })
  leagues(@CurrentUser() ownerId: string, @Param('saveId', ParseUUIDPipe) saveId: string,
    @Query('season', new ParseIntPipe({ optional: true })) season?: number) {
    return this.saves.leagues(ownerId, saveId, season);
  }

  @Get(':saveId/competitions/seasons')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ schema: { type: 'array', items: { type: 'integer' } } })
  competitionSeasons(@CurrentUser() ownerId: string, @Param('saveId', ParseUUIDPipe) saveId: string) {
    return this.saves.competitionSeasons(ownerId, saveId);
  }
}
