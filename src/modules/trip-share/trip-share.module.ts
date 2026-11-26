import { Module } from '@nestjs/common';
import { TripShareCreateController, TripSharePublicController } from './trip-share.controller';
import { TripShareService } from './trip-share.service';

@Module({
  controllers: [TripSharePublicController, TripShareCreateController],
  providers: [TripShareService],
})
export class TripShareModule {}
