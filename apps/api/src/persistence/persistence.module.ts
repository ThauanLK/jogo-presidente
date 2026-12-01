import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { SaveAccess } from './save-access';

@Global()
@Module({ providers: [PrismaService, SaveAccess], exports: [PrismaService, SaveAccess] })
export class PersistenceModule {}
