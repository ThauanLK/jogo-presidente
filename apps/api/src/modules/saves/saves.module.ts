import { Module } from '@nestjs/common';
import { CalendarModule } from '../calendar/calendar.module';
import { ClubModule } from '../club/club.module';
import { CompetitionsModule } from '../competitions/competitions.module';
import { EventsModule } from '../events/events.module';
import { InboxController } from '../events/inbox.controller';
import { FacilitiesModule } from '../facilities/facilities.module';
import { FinanceModule } from '../finance/finance.module';
import { MarketModule } from '../market/market.module';
import { StakeholdersModule } from '../stakeholders/stakeholders.module';
import { OverviewController } from './overview.controller';
import { ManagementController } from './management.controller';
import { SavesController } from './saves.controller';
import { SavesService } from './saves.service';

@Module({
  imports: [CalendarModule, ClubModule, CompetitionsModule, EventsModule, FacilitiesModule, FinanceModule, MarketModule, StakeholdersModule],
  controllers: [SavesController, OverviewController, InboxController, ManagementController],
  providers: [SavesService],
})
export class SavesModule {}
