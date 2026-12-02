import type { CreateSave, OverviewItem, SaveSummary } from '@jogo/api-client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';
import { DecisionSummaryDto, SeasonObjectiveDto } from '../presidency/presidency.dto';
import { TurnSummaryDto } from '../turn/turn.dto';

export class CreateSaveDto implements CreateSave {
  @ApiProperty({ minLength: 2, maxLength: 80 })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Length(2, 80)
  name!: string;
}

export class SaveSummaryDto implements SaveSummary {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  clubName!: string;

  @ApiProperty({ format: 'date' })
  currentDate!: string;

  @ApiProperty()
  revision!: number;
}

class NextItemDto {
  @ApiProperty()
  title!: string;

  @ApiProperty({ format: 'date' })
  date!: string;
}

export class DashboardDto extends SaveSummaryDto {
  @ApiProperty({ example: '240000000', description: 'Saldo em centavos.' })
  cashCents!: string;

  @ApiProperty({ description: 'Caixa separado para despesas com data marcada, em centavos.' })
  heldCashCents!: string;

  @ApiProperty({ example: '80000000', description: 'Orçamento de futebol disponível em centavos.' })
  footballBudgetCents!: string;

  @ApiProperty({ description: 'Saldo da reserva em centavos.' })
  reserveCents!: string;

  @ApiProperty({ description: 'Saldo da dívida orçamentária em centavos.' })
  debtCents!: string;

  @ApiProperty({ description: 'Orçamento operacional disponível em centavos.' })
  operationsBudgetCents!: string;

  @ApiProperty({ minimum: 0, maximum: 100 })
  fanSupport!: number;

  @ApiProperty({ minimum: 0, maximum: 100 })
  boardConfidence!: number;

  @ApiProperty() pendingDecisions!: number;

  @ApiProperty() unreadMessages!: number;

  @ApiProperty({ type: SeasonObjectiveDto, nullable: true })
  objective!: SeasonObjectiveDto | null;

  @ApiProperty({ type: DecisionSummaryDto, nullable: true })
  lastDecision!: DecisionSummaryDto | null;

  @ApiProperty({ type: NextItemDto, nullable: true })
  nextItem!: NextItemDto | null;

  @ApiProperty({ type: TurnSummaryDto, nullable: true })
  lastTurn!: TurnSummaryDto | null;
}

export class OverviewItemDto implements OverviewItem {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty()
  detail!: string;

  @ApiPropertyOptional()
  value?: string;

  @ApiPropertyOptional({ type: String, enum: ['money', 'date', 'score', 'text'] })
  valueKind?: OverviewItem['valueKind'];
}
