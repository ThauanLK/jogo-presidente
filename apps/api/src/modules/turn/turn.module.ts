import { Module } from '@nestjs/common';
import { CalendarModule } from '../calendar/calendar.module';
import { ClubModule } from '../club/club.module';
import { CompetitionsModule } from '../competitions/competitions.module';
import { EventsModule } from '../events/events.module';
import { FacilitiesModule } from '../facilities/facilities.module';
import { FinanceModule } from '../finance/finance.module';
import { MarketModule } from '../market/market.module';
import { StakeholdersModule } from '../stakeholders/stakeholders.module';
import { TurnController } from './turn.controller';
import { TurnService } from './turn.service';

@Module({
  imports: [CalendarModule, ClubModule, CompetitionsModule, EventsModule, FacilitiesModule, FinanceModule, MarketModule, StakeholdersModule],
  controllers: [TurnController],
  providers: [TurnService],
})
export class TurnModule {}
