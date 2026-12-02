import { ApiProperty } from '@nestjs/swagger';

class CashStatementEntryDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty() description!: string;
  @ApiProperty() amountCents!: string;
}

export class CashStatementDto {
  @ApiProperty() page!: number;
  @ApiProperty() pageCount!: number;
  @ApiProperty({ type: CashStatementEntryDto, isArray: true }) entries!: CashStatementEntryDto[];
}
