import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsInt, Matches, Max, Min } from 'class-validator';
import type { Prisma } from '../../generated/prisma/client';
import { FixtureDto } from '../competitions/competitions.dto';

export class AdvanceTurnDto {
  @ApiProperty({ format: 'date' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  expectedDate!: string;

  @ApiProperty({ minimum: 0, maximum: 2_147_483_646 })
  @IsInt()
  @Min(0)
  @Max(2_147_483_646)
  expectedRevision!: number;
}

class RoundReactionDto {
  @ApiProperty() fanChange!: number;
  @ApiProperty() boardChange!: number;
  @ApiProperty({ type: Boolean, nullable: true }) seasonGoalReached!: boolean | null;
}

class ReserveDepositDto {
  @ApiProperty() objective!: string;
  @ApiProperty() amountCents!: string;
  @ApiProperty() deposited!: boolean;
}

export class TurnSummaryDto {
  @ApiPropertyOptional() renewalAvailable?: boolean;
  @ApiProperty({ format: 'date' })
  previousDate!: string;

  @ApiProperty({ format: 'date' })
  currentDate!: string;

  @ApiProperty()
  revision!: number;

  @ApiProperty({ type: FixtureDto, isArray: true })
  matches!: FixtureDto[];

  @ApiProperty({ type: String, isArray: true })
  commitments!: string[];

  @ApiProperty({ type: Number, nullable: true })
  position!: number | null;

  @ApiProperty({ description: 'Folha paga no dia, em centavos.' })
  payrollCents!: string;

  @ApiProperty({ description: 'Bilheteria recebida no dia, em centavos.' })
  gateCents!: string;

  @ApiProperty({ description: 'Saldo após o fechamento do dia, em centavos.' })
  cashCents!: string;

  @ApiPropertyOptional({ type: RoundReactionDto })
  reaction?: RoundReactionDto;

  @ApiPropertyOptional({ type: ReserveDepositDto })
  reserveDeposit?: ReserveDepositDto;

  @ApiPropertyOptional({ type: String, isArray: true })
  activities?: string[];
}

export function savedTurn(summary: Prisma.JsonValue): TurnSummaryDto {
  return summary as unknown as TurnSummaryDto;
}
