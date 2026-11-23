import { Module } from '@nestjs/common';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import { DestinationsAdminController, DestinationsPublicController } from './destinations.controller';
import { DestinationsService } from './destinations.service';

@Module({
  imports: [AdminAuthModule],
  controllers: [DestinationsPublicController, DestinationsAdminController],
  providers: [DestinationsService],
})
export class DestinationsModule {}