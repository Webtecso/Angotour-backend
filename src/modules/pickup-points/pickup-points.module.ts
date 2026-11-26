import { Module } from '@nestjs/common';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import { PickupPointsAdminController, PickupPointsPublicController } from './pickup-points.controller';
import { PickupPointsService } from './pickup-points.service';

@Module({
  imports: [AdminAuthModule],
  controllers: [PickupPointsPublicController, PickupPointsAdminController],
  providers: [PickupPointsService],
})
export class PickupPointsModule {}