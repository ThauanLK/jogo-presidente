import { Module } from '@nestjs/common';
import { ClubModule } from '../club/club.module';
import { CompetitionsModule } from '../competitions/competitions.module';
import { EventsModule } from '../events/events.module';
import { FinanceModule } from '../finance/finance.module';
import { StakeholdersModule } from '../stakeholders/stakeholders.module';
import { PresidencyController } from './presidency.controller';
import { PresidencyService } from './presidency.service';

@Module({
  imports: [ClubModule, CompetitionsModule, EventsModule, FinanceModule, StakeholdersModule],
  controllers: [PresidencyController],
  providers: [PresidencyService],
})
export class PresidencyModule {}
