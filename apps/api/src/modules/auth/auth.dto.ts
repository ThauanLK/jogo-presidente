import type { AccessToken, Credentials } from '@jogo/api-client';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';

export class CredentialsDto implements Credentials {
  @ApiProperty({ format: 'email', maxLength: 254 })
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ format: 'password', minLength: 10, maxLength: 128, writeOnly: true })
  @IsString()
  @Length(10, 128)
  password!: string;
}

export class AccessTokenDto implements AccessToken {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty({ description: 'Duração em segundos.' })
  expiresIn!: number;
}
