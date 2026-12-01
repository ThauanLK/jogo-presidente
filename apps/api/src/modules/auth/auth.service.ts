import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { apiError } from '../../errors';
import { PrismaService } from '../../persistence/prisma.service';
import { AccessTokenDto, CredentialsDto } from './auth.dto';

const sessionSeconds = 60 * 60;
const keyLength = 64;

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

@Injectable()
export class AuthService {
  constructor(private readonly db: PrismaService, private readonly jwt: JwtService) {}

  async register({ email, password }: CredentialsDto): Promise<AccessTokenDto> {
    const salt = randomBytes(16);
    const key = await deriveKey(password, salt);
    try {
      const user = await this.db.user.create({
        data: { email, passwordHash: `${salt.toString('hex')}:${key.toString('hex')}` },
        select: { id: true },
      });
      return this.createSession(user.id);
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        throw apiError(409, 'ACCOUNT_EXISTS', 'Já existe uma conta com este e-mail.');
      }
      throw error;
    }
  }

  async login({ email, password }: CredentialsDto): Promise<AccessTokenDto> {
    const user = await this.db.user.findUnique({ where: { email } });
    const [salt, storedKey] = user?.passwordHash.split(':') ?? [];
    const expected = storedKey ? Buffer.from(storedKey, 'hex') : Buffer.alloc(keyLength);
    const actual = await deriveKey(password, salt ? Buffer.from(salt, 'hex') : Buffer.alloc(16));
    if (!user || expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw apiError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha inválidos.');
    }
    return this.createSession(user.id);
  }

  private async createSession(userId: string): Promise<AccessTokenDto> {
    const accessToken = await this.jwt.signAsync({ sub: userId }, { expiresIn: sessionSeconds });
    return { accessToken, expiresIn: sessionSeconds };
  }
}
