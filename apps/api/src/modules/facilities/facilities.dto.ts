import { ApiProperty } from '@nestjs/swagger';

class ProjectQuoteDto {
  @ApiProperty() targetLevel!: number;
  @ApiProperty() costCents!: string;
  @ApiProperty() durationDays!: number;
  @ApiProperty() effect!: string;
}

class StadiumInterventionDto {
  @ApiProperty() title!: string;
  @ApiProperty({ type: Number, nullable: true }) addedSeats!: number | null;
  @ApiProperty() costCents!: string;
  @ApiProperty() durationDays!: number;
  @ApiProperty() benefit!: string;
  @ApiProperty() supporterImpact!: string;
}

class StadiumAreaDto {
  @ApiProperty({ description: 'Identificador da etapa, usado na decisão stage:<key>.' }) key!: string;
  @ApiProperty() title!: string;
  @ApiProperty() costCents!: string;
  @ApiProperty() durationDays!: number;
  @ApiProperty() addedSeats!: number;
  @ApiProperty({ type: String, format: 'date', nullable: true }) dueDate!: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) completedOn!: string | null;
  @ApiProperty({ type: StadiumInterventionDto, isArray: true }) interventions!: StadiumInterventionDto[];
}

class StadiumPlanDto {
  @ApiProperty() currentCapacity!: number;
  @ApiProperty() addedSeats!: number;
  @ApiProperty({ type: StadiumAreaDto, isArray: true }) areas!: StadiumAreaDto[];
}

class FacilityDetailsDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() kind!: string;
  @ApiProperty() level!: number;
  @ApiProperty({ type: ProjectQuoteDto, nullable: true }) quote!: ProjectQuoteDto | null;
  @ApiProperty({ type: StadiumPlanDto, nullable: true }) stadiumPlan!: StadiumPlanDto | null;
}

class CapitalProjectDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) facilityId!: string;
  @ApiProperty() facilityName!: string;
  @ApiProperty({ type: String, nullable: true }) stageName!: string | null;
  @ApiProperty() targetLevel!: number;
  @ApiProperty() costCents!: string;
  @ApiProperty({ format: 'date' }) dueDate!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) completedOn!: string | null;
}

export class FacilitiesManagementDto {
  @ApiProperty() revision!: number;
  @ApiProperty({ type: FacilityDetailsDto, isArray: true }) facilities!: FacilityDetailsDto[];
  @ApiProperty({ type: CapitalProjectDto, isArray: true }) projects!: CapitalProjectDto[];
}
