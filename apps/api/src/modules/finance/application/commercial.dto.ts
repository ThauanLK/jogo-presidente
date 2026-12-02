import { ApiProperty } from '@nestjs/swagger';

class SponsorDto {
  @ApiProperty() name!: string;
  @ApiProperty() monthlyCents!: string;
  @ApiProperty({ format: 'date' }) endsOn!: string;
  @ApiProperty() canRenew!: boolean;
}

class SponsorOfferDto {
  @ApiProperty() key!: string;
  @ApiProperty() name!: string;
  @ApiProperty() monthlyCents!: string;
  @ApiProperty() negotiated!: boolean;
}

class SponsorTermDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() status!: string;
  @ApiProperty() monthlyCents!: string;
  @ApiProperty({ format: 'date' }) startsOn!: string;
  @ApiProperty({ format: 'date' }) endsOn!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) closedOn!: string | null;
}

class MembershipOfferDto {
  @ApiProperty() key!: string;
  @ApiProperty() name!: string;
  @ApiProperty() feeCents!: string;
}

class MembershipMonthDto {
  @ApiProperty({ format: 'date' }) month!: string;
  @ApiProperty() plan!: string;
  @ApiProperty() members!: number;
  @ApiProperty() revenueCents!: string;
  @ApiProperty() expenseCents!: string;
}

export class CommercialManagementDto {
  @ApiProperty() revision!: number;
  @ApiProperty({ type: SponsorDto, nullable: true }) sponsor!: SponsorDto | null;
  @ApiProperty({ type: SponsorOfferDto, isArray: true }) offers!: SponsorOfferDto[];
  @ApiProperty({ type: SponsorTermDto, isArray: true }) sponsorshipHistory!: SponsorTermDto[];
  @ApiProperty({ type: String, nullable: true }) plan!: string | null;
  @ApiProperty() members!: number;
  @ApiProperty({ type: MembershipOfferDto, isArray: true }) plans!: MembershipOfferDto[];
  @ApiProperty({ type: MembershipMonthDto, isArray: true }) membershipHistory!: MembershipMonthDto[];
}
