import { Body, Controller, Header, HttpCode, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { AccessTokenDto, CredentialsDto } from './auth.dto';
import { Public } from './auth.guard';
import { AuthService } from './auth.service';

@Public()
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: AccessTokenDto })
  register(@Body() credentials: CredentialsDto) {
    return this.auth.register(credentials);
  }

  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AccessTokenDto })
  login(@Body() credentials: CredentialsDto) {
    return this.auth.login(credentials);
  }
}
