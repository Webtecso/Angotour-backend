import { Module } from '@nestjs/common';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import { DriverWalletModule } from '../driver-wallet/driver-wallet.module';
import { AdminSubscriptionsController, DriverSubscriptionController } from './driver-subscription.controller';
import { DriverSubscriptionService } from './driver-subscription.service';

@Module({
  imports: [DriverWalletModule, AdminAuthModule],
  controllers: [DriverSubscriptionController, AdminSubscriptionsController],
  providers: [DriverSubscriptionService],
  exports: [DriverSubscriptionService],
})
export class DriverSubscriptionModule {}