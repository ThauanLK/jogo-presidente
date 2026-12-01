import { ApiProperty } from '@nestjs/swagger';
import { EventOptionDto } from '../presidency/presidency.dto';

export const messageCategories = ['board', 'supporters', 'press', 'financial', 'injuries', 'hiring', 'academy', 'sponsors'] as const;
export type MessageCategory = typeof messageCategories[number];

class MessageDecisionDto {
  @ApiProperty({ type: String, nullable: true }) answer!: string | null;
  @ApiProperty({ type: EventOptionDto, isArray: true }) options!: EventOptionDto[];
}

class InboxMessageDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() message!: string;
  @ApiProperty({ format: 'date' }) gameDate!: string;
  @ApiProperty({ enum: messageCategories }) category!: MessageCategory;
  @ApiProperty() priority!: number;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) readAt!: string | null;
  @ApiProperty({ type: MessageDecisionDto, nullable: true }) decision!: MessageDecisionDto | null;
}

export class InboxDto {
  @ApiProperty() revision!: number;
  @ApiProperty() unreadCount!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageCount!: number;
  @ApiProperty({ type: InboxMessageDto, isArray: true }) messages!: InboxMessageDto[];
}

export class ReadMessageDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'date-time' }) readAt!: string;
}
