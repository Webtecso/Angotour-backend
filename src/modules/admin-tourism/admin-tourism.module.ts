import { Module } from '@nestjs/common';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import { AdminTourismController } from './admin-tourism.controller';
import { AdminTourismService } from './admin-tourism.service';

@Module({
  imports: [AdminAuthModule],
  controllers: [AdminTourismController],
  providers: [AdminTourismService],
})
export class AdminTourismModule {}