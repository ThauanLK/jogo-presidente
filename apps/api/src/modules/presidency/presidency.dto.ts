import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsObject, IsString, IsUUID, Length, Matches, Max, Min, ValidateIf, ValidateNested } from 'class-validator';
import type { Prisma } from '../../generated/prisma/client';
import { budgetCategories } from '../finance/domain/budget';

const decisions = ['budget', 'reserve', 'coach', 'objective', 'event', 'market', 'facility', 'contract', 'academy', 'sponsor', 'membership'] as const;

class BudgetPercentagesDto {
  @ApiProperty({ minimum: 0, maximum: 100 }) @IsInt() @Min(0) @Max(100) football!: number;
  @ApiProperty({ minimum: 0, maximum: 100 }) @IsInt() @Min(0) @Max(100) operations!: number;
  @ApiProperty({ minimum: 0, maximum: 100 }) @IsInt() @Min(0) @Max(100) salaries!: number;
  @ApiProperty({ minimum: 0, maximum: 100 }) @IsInt() @Min(0) @Max(100) reserve!: number;
}

export class RenewalTermsDto {
  @ApiProperty() @IsInt() @Min(1) @Max(5) seasons!: number;
  @ApiProperty() @IsString() @Matches(/^[1-9]\d{0,11}$/) monthlyWageCents!: string;
  @ApiProperty() @IsString() @Matches(/^(0|[1-9]\d{0,11})$/) signingBonusCents!: string;
  @ApiProperty() @IsBoolean() autoRenew!: boolean;
}

export class PresidentialCommandDto {
  @ApiPropertyOptional({ type: RenewalTermsDto }) @ValidateIf((_command, value) => value !== undefined)
  @IsObject() @ValidateNested() @Type(() => RenewalTermsDto) terms?: RenewalTermsDto;
  @ApiProperty({ minimum: 0, maximum: 2_147_483_646 })
  @IsInt()
  @Min(0)
  @Max(2_147_483_646)
  expectedRevision!: number;

  @ApiProperty({ enum: decisions })
  @IsIn(decisions)
  action!: typeof decisions[number];

  @ApiProperty()
  @IsString()
  @Length(1, 40)
  choice!: string;

  @ApiPropertyOptional({ description: 'Valor em centavos da movimentação ou proposta.' })
  @ValidateIf((_command, value) => value !== undefined)
  @IsString()
  @Matches(/^[1-9]\d{0,11}$/)
  amountCents?: string;

  @ApiPropertyOptional({ type: BudgetPercentagesDto })
  @ValidateIf((_command, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => BudgetPercentagesDto)
  allocations?: BudgetPercentagesDto;

  @ApiPropertyOptional({ minimum: 1, maximum: 100 })
  @ValidateIf((_command, value) => value !== undefined)
  @IsInt() @Min(1) @Max(100)
  percentage?: number;

  @ApiPropertyOptional({ description: 'Objetivo da reserva ou finalidade do resgate.' })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @ValidateIf((_command, value) => value !== undefined)
  @IsString() @Length(1, 80)
  purpose?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_command, value) => value !== undefined)
  @IsUUID('4')
  eventId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Atleta, proposta ou instalação alvo da ação.' })
  @ValidateIf((_command, value) => value !== undefined)
  @IsUUID('4')
  entityId?: string;
}

export class DecisionSummaryDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() revision!: number;
  @ApiProperty({ format: 'date' }) gameDate!: string;
  @ApiProperty() title!: string;
  @ApiProperty() message!: string;
  @ApiProperty() cashChangeCents!: string;
  @ApiProperty() reserveChangeCents!: string;
  @ApiProperty() footballChangeCents!: string;
  @ApiProperty() operationsChangeCents!: string;
  @ApiProperty() fanChange!: number;
  @ApiProperty() boardChange!: number;
  @ApiPropertyOptional({ enum: decisions }) action?: typeof decisions[number];
  @ApiPropertyOptional() salaryBudgetChangeCents?: string;
  @ApiPropertyOptional() reserveBudgetChangeCents?: string;
  @ApiPropertyOptional() debtChangeCents?: string;
}

export function savedDecision(summary: Prisma.JsonValue, fingerprint?: string): DecisionSummaryDto {
  const record = summary as unknown as DecisionSummaryDto;
  if (!record.action && fingerprint?.startsWith('[')) return { ...record, action: JSON.parse(fingerprint)[1] };
  return record;
}

class PresidencyBalancesDto {
  @ApiProperty() cashCents!: string;
  @ApiProperty() heldCashCents!: string;
  @ApiProperty() reserveCents!: string;
  @ApiProperty() debtCents!: string;
  @ApiProperty() footballBudgetCents!: string;
  @ApiProperty() operationsBudgetCents!: string;
}

class BudgetAllocationDto {
  @ApiProperty({ enum: budgetCategories }) category!: typeof budgetCategories[number];
  @ApiProperty() percentage!: number;
  @ApiProperty() allocatedCents!: string;
  @ApiProperty() committedCents!: string;
}

class BudgetPlanDto {
  @ApiProperty() totalCents!: string;
  @ApiProperty({ type: BudgetAllocationDto, isArray: true }) allocations!: BudgetAllocationDto[];
  @ApiProperty() unallocatedCents!: string;
  @ApiProperty() salariesPaidCents!: string;
}

class ReservePlanDto {
  @ApiProperty() objective!: string;
  @ApiProperty({ type: String, nullable: true }) fixedCents!: string | null;
  @ApiProperty({ type: Number, nullable: true }) percentage!: number | null;
  @ApiProperty() monthlyCents!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) nextDeposit!: string | null;
}

class CoachDto {
  @ApiProperty() name!: string;
  @ApiProperty() skill!: number;
  @ApiProperty() weeklyWageCents!: string;
  @ApiProperty() monthlyWageCents!: string;
}

class CoachCandidateDto extends CoachDto {
  @ApiProperty() id!: string;
  @ApiProperty() feeCents!: string;
  @ApiProperty() fanChange!: number;
  @ApiProperty() boardChange!: number;
}

export class SeasonObjectiveDto {
  @ApiProperty({ format: 'uuid' }) editionId!: string;
  @ApiProperty() leagueName!: string;
  @ApiProperty() season!: number;
  @ApiProperty() targetPosition!: number;
  @ApiProperty({ type: Number, nullable: true }) position!: number | null;
  @ApiProperty({ enum: ['pending', 'in-progress', 'achieved', 'missed'] }) status!: 'pending' | 'in-progress' | 'achieved' | 'missed';
  @ApiProperty({ type: Number, isArray: true }) availableTargets!: number[];
}

export class EventOptionDto {
  @ApiProperty() id!: string;
  @ApiProperty() label!: string;
  @ApiProperty() costCents!: string;
  @ApiProperty() fanChange!: number;
  @ApiProperty() boardChange!: number;
}

class EventDecisionDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() message!: string;
  @ApiProperty({ format: 'date' }) gameDate!: string;
  @ApiProperty({ type: String, nullable: true }) answer!: string | null;
  @ApiProperty({ type: EventOptionDto, isArray: true }) options!: EventOptionDto[];
}

export class PresidencyDto {
  @ApiProperty() revision!: number;
  @ApiProperty({ type: PresidencyBalancesDto }) balances!: PresidencyBalancesDto;
  @ApiProperty({ type: CoachDto, nullable: true }) coach!: CoachDto | null;
  @ApiProperty({ type: CoachCandidateDto, isArray: true }) candidates!: CoachCandidateDto[];
  @ApiProperty({ type: SeasonObjectiveDto, nullable: true }) objective!: SeasonObjectiveDto | null;
  @ApiProperty({ type: EventDecisionDto, isArray: true }) events!: EventDecisionDto[];
  @ApiProperty({ type: DecisionSummaryDto, isArray: true }) history!: DecisionSummaryDto[];
  @ApiProperty({ type: BudgetPlanDto }) budget!: BudgetPlanDto;
  @ApiProperty({ type: ReservePlanDto, nullable: true }) reserve!: ReservePlanDto | null;
}
