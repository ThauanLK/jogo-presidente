import { ApiProperty } from '@nestjs/swagger';

class CashFlowItemDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() description!: string;
  @ApiProperty() amountCents!: string;
}

class CashFlowDayDto {
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty() changeCents!: string;
  @ApiProperty() balanceCents!: string;
  @ApiProperty({ type: CashFlowItemDto, isArray: true }) entries!: CashFlowItemDto[];
}

export class CashProjectionDto {
  @ApiProperty() cashCents!: string;
  @ApiProperty() heldCashCents!: string;
  @ApiProperty({ type: CashFlowDayDto, isArray: true }) days!: CashFlowDayDto[];
}
