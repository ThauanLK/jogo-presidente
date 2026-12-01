import { CanActivate, ExecutionContext, Injectable, SetMetadata, createParamDecorator } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { apiError } from '../../errors';

const publicRoute = Symbol('publicRoute');
export const Public = () => SetMetadata(publicRoute, true);

interface AuthRequest {
  headers: { authorization?: string };
  userId?: string;
}

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext) =>
  context.switchToHttp().getRequest<AuthRequest>().userId,
);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext) {
    if (this.reflector.getAllAndOverride<boolean>(publicRoute, [context.getHandler(), context.getClass()])) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const token = request.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) throw apiError(401, 'AUTH_REQUIRED', 'Entre para continuar.');

    try {
      const payload = await this.jwt.verifyAsync<{ sub?: string }>(token);
      if (!payload.sub) throw new Error('Token sem titular.');
      request.userId = payload.sub;
      return true;
    } catch {
      throw apiError(401, 'INVALID_SESSION', 'Sua sessão expirou. Entre novamente.');
    }
  }
}
