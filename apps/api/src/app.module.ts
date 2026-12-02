import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { HealthController } from './health.controller';
import { AuthModule } from './modules/auth/auth.module';
import { SavesModule } from './modules/saves/saves.module';
import { TurnModule } from './modules/turn/turn.module';
import { PersistenceModule } from './persistence/persistence.module';
import { PresidencyModule } from './modules/presidency/presidency.module';
import { MetricsController, RuntimeMetrics } from './runtime-metrics';

@Module({
  imports: [PersistenceModule, AuthModule, SavesModule, TurnModule, PresidencyModule],
  controllers: [HealthController, MetricsController],
  providers: [RuntimeMetrics, { provide: APP_INTERCEPTOR, useExisting: RuntimeMetrics }],
})
export class AppModule {}
