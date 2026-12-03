import { ApiProperty } from '@nestjs/swagger';

class PlayerTermDto {
  @ApiProperty() signingBonusCents!: string;
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() clubName!: string;
  @ApiProperty({ format: 'date' }) startsOn!: string;
  @ApiProperty({ format: 'date' }) endsOn!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) closedOn!: string | null;
  @ApiProperty({ type: String, nullable: true }) endReason!: string | null;
  @ApiProperty() autoRenew!: boolean;
  @ApiProperty() monthlyWageCents!: string;
}

class AcademySeasonDto {
  @ApiProperty() season!: number;
  @ApiProperty() appearances!: number;
  @ApiProperty() goals!: number;
  @ApiProperty() assists!: number;
  @ApiProperty() initialSkill!: number;
  @ApiProperty() finalSkill!: number;
  @ApiProperty() technique!: number;
  @ApiProperty() fitness!: number;
}

class CareerPlayerDto {
  @ApiProperty() age!: number;
  @ApiProperty() potential!: number;
  @ApiProperty() monthlyWageCents!: string;
  @ApiProperty({ type: String, nullable: true }) marketValueCents!: string | null;
  @ApiProperty() renewalPending!: boolean;
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() position!: string;
  @ApiProperty() skill!: number;
  @ApiProperty({ type: Number, nullable: true }) technique!: number | null;
  @ApiProperty({ type: Number, nullable: true }) fitness!: number | null;
  @ApiProperty({ enum: ['academy', 'professional', 'transferred', 'released', 'loaned-in', 'loaned-out'] })
  status!: 'academy' | 'professional' | 'transferred' | 'released' | 'loaned-in' | 'loaned-out';
  @ApiProperty({ type: String, format: 'date', nullable: true }) loanReturnsOn!: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) joinedOn!: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) promotedOn!: string | null;
  @ApiProperty() canPromote!: boolean;
  @ApiProperty() canRenew!: boolean;
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) contractId!: string | null;
  @ApiProperty({ type: PlayerTermDto, isArray: true }) contracts!: PlayerTermDto[];
  @ApiProperty({ type: AcademySeasonDto, isArray: true }) academyStats!: AcademySeasonDto[];
}

export class CareerClubDto {
  @ApiProperty() revision!: number;
  @ApiProperty({ type: CareerPlayerDto, isArray: true }) players!: CareerPlayerDto[];
}
