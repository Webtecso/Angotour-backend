import { Module } from '@nestjs/common';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import { PlatformParamsController } from './platform-params.controller';
import { PlatformParamsService } from './platform-params.service';

@Module({
  imports: [AdminAuthModule],
  controllers: [PlatformParamsController],
  providers: [PlatformParamsService],
})
export class PlatformParamsModule {}