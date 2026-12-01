import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { AuthModule } from './modules/auth/auth.module';
import { SavesModule } from './modules/saves/saves.module';
import { TurnModule } from './modules/turn/turn.module';
import { PersistenceModule } from './persistence/persistence.module';
import { PresidencyModule } from './modules/presidency/presidency.module';

@Module({
  imports: [PersistenceModule, AuthModule, SavesModule, TurnModule, PresidencyModule],
  controllers: [HealthController],
})
export class AppModule {}
