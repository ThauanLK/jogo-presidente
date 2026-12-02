import { ApiProperty } from '@nestjs/swagger';

export class EconomyDto {
  @ApiProperty() season!: number;
  @ApiProperty() incomeCents!: string;
  @ApiProperty() expensesCents!: string;
  @ApiProperty() payrollCents!: string;
  @ApiProperty() gateCents!: string;
  @ApiProperty() sponsorshipCents!: string;
}
