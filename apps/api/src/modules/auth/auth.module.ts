import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { requireEnvironment } from '../../config';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';

@Module({
  imports: [JwtModule.registerAsync({
    useFactory: () => {
      const secret = requireEnvironment('JWT_SECRET');
      if (Buffer.byteLength(secret) < 32) throw new Error('JWT_SECRET precisa ter ao menos 32 bytes.');
      return {
        secret,
        signOptions: { algorithm: 'HS256', issuer: 'presidencia', audience: 'presidencia-api' },
        verifyOptions: { algorithms: ['HS256'], issuer: 'presidencia', audience: 'presidencia-api' },
      };
    },
  })],
  controllers: [AuthController],
  providers: [AuthService, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AuthModule {}
