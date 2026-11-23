import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import { RewardRedemption } from './entities/reward-redemption.entity';
import { RewardsService } from './rewards.service';
import { RewardsController } from './rewards.controller';
import { AdminRewardsController } from './rewards-admin.controller';

@Module({
  imports: [TypeOrmModule.forFeature([RewardRedemption]), AdminAuthModule],
  controllers: [RewardsController, AdminRewardsController],
  providers: [RewardsService],
})
export class RewardsModule {}