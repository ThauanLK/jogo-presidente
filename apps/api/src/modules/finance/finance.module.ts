import { Module } from '@nestjs/common';
import { FinanceService } from './application/finance.service';
import { CommercialService } from './application/commercial';

@Module({ providers: [FinanceService, CommercialService], exports: [FinanceService, CommercialService] })
export class FinanceModule {}
