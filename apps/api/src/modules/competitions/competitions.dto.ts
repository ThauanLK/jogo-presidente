import { ApiProperty } from '@nestjs/swagger';

class LeagueClubDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  isManaged!: boolean;
}

class ScoreDto {
  @ApiProperty()
  homeGoals!: number;

  @ApiProperty()
  awayGoals!: number;
}

export class FixtureDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  round!: number;

  @ApiProperty({ format: 'date' })
  gameDate!: string;

  @ApiProperty({ type: LeagueClubDto })
  home!: LeagueClubDto;

  @ApiProperty({ type: LeagueClubDto })
  away!: LeagueClubDto;

  @ApiProperty({ type: ScoreDto, nullable: true })
  score!: ScoreDto | null;
}

class LeagueStandingDto {
  @ApiProperty({ type: LeagueClubDto })
  club!: LeagueClubDto;

  @ApiProperty()
  position!: number;

  @ApiProperty()
  played!: number;

  @ApiProperty()
  won!: number;

  @ApiProperty()
  drawn!: number;

  @ApiProperty()
  lost!: number;

  @ApiProperty()
  goalsFor!: number;

  @ApiProperty()
  goalsAgainst!: number;

  @ApiProperty()
  goalDifference!: number;

  @ApiProperty()
  points!: number;
}

export class LeagueDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  season!: number;

  @ApiProperty({ type: LeagueStandingDto, isArray: true })
  standings!: LeagueStandingDto[];

  @ApiProperty({ type: FixtureDto, isArray: true })
  fixtures!: FixtureDto[];
}
