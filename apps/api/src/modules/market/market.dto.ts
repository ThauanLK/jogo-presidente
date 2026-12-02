import { ApiProperty } from '@nestjs/swagger';

export const transferStatuses = ['countered', 'agreed', 'completed', 'rejected', 'expired', 'withdrawn'] as const;
export type TransferStatus = typeof transferStatuses[number];

class LoanQuoteDto {
  @ApiProperty() duration!: number;
  @ApiProperty() feeCents!: string;
}

class MarketPlayerDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() clubName!: string;
  @ApiProperty() position!: string;
  @ApiProperty() ownPlayer!: boolean;
  @ApiProperty() inNegotiation!: boolean;
  @ApiProperty() onLoan!: boolean;
  @ApiProperty({ type: LoanQuoteDto, isArray: true }) loanOptions!: LoanQuoteDto[];
  @ApiProperty({ enum: ['unseen', 'pending', 'ready'] }) scouting!: 'unseen' | 'pending' | 'ready';
  @ApiProperty({ type: String, format: 'date', nullable: true }) readyOn!: string | null;
  @ApiProperty({ type: Number, nullable: true }) skill!: number | null;
  @ApiProperty({ type: String, nullable: true }) marketValueCents!: string | null;
  @ApiProperty({ type: String, nullable: true }) weeklyWageCents!: string | null;
  @ApiProperty({ type: String, nullable: true }) monthlyWageCents!: string | null;
}

class PlayerLoanDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() playerName!: string;
  @ApiProperty() origin!: string;
  @ApiProperty() destination!: string;
  @ApiProperty({ format: 'date' }) startsOn!: string;
  @ApiProperty({ format: 'date' }) returnsOn!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) returnedOn!: string | null;
  @ApiProperty() feeCents!: string;
  @ApiProperty() appearances!: number;
  @ApiProperty() wins!: number;
  @ApiProperty() draws!: number;
  @ApiProperty({ type: Number, nullable: true }) averageRating!: number | null;
}

class TransferOfferDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() playerName!: string;
  @ApiProperty() counterparty!: string;
  @ApiProperty({ enum: ['buy', 'sell'] }) direction!: 'buy' | 'sell';
  @ApiProperty({ enum: transferStatuses }) status!: TransferStatus;
  @ApiProperty() proposedCents!: string;
  @ApiProperty() priceCents!: string;
  @ApiProperty({ format: 'date' }) expiresOn!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) effectiveOn!: string | null;
}

export class MarketDto {
  @ApiProperty() revision!: number;
  @ApiProperty() windowOpen!: boolean;
  @ApiProperty({ type: String, format: 'date', nullable: true }) closesOn!: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) nextOpening!: string | null;
  @ApiProperty() delegatedLimitCents!: string;
  @ApiProperty({ description: 'Verba livre da alocação de Transferências em Finanças.' }) transferBudgetCents!: string;
  @ApiProperty({ description: 'Teto de compra limitado pela verba e pelo caixa livre.' }) purchaseLimitCents!: string;
  @ApiProperty({ description: 'Alçada aplicável ao diretor com a verba e o caixa atuais.' }) effectiveDelegatedLimitCents!: string;
  @ApiProperty({ type: MarketPlayerDto, isArray: true }) players!: MarketPlayerDto[];
  @ApiProperty({ type: TransferOfferDto, isArray: true }) offers!: TransferOfferDto[];
  @ApiProperty({ type: PlayerLoanDto, isArray: true }) loans!: PlayerLoanDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageCount!: number;
}
