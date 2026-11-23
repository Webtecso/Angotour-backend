import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { IsBoolean, IsInt, Max, Min } from 'class-validator';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { Roles } from '../admin-auth/roles.decorator';
import { RolesGuard } from '../admin-auth/roles.guard';
import { DriverSubscriptionService } from './driver-subscription.service';

class GrantSubscriptionDto {
  @IsInt()
  @Min(1)
  @Max(365)
  days: number;
}

class SubscriptionSettingsDto {
  @IsInt()
  @Min(100)
  @Max(5000000)
  feeKz: number;

  @IsInt()
  @Min(1)
  @Max(365)
  periodDays: number;

  @IsBoolean()
  enabled: boolean;
}

/** Motorista: o id vem sempre do token (driver-jwt). */
@Controller('driver/subscription')
@UseGuards(AuthGuard('driver-jwt'))
export class DriverSubscriptionController {
  constructor(private readonly subs: DriverSubscriptionService) {}

  @Get()
  status(@Req() req: any) {
    return this.subs.status(req.user.driverId);
  }

  @Post('subscribe')
  subscribe(@Req() req: any) {
    return this.subs.subscribe(req.user.driverId);
  }
}

/** Admin (papel operations): definicoes, visao geral e concessao de dias gratis. */
@Controller('admin/subscriptions')
@UseGuards(AuthGuard('admin-jwt'), RolesGuard)
@Roles('operations')
export class AdminSubscriptionsController {
  constructor(private readonly subs: DriverSubscriptionService, private readonly audit: AdminAuditService) {}

  @Get()
  overview() {
    return this.subs.adminOverview();
  }

  @Get('drivers')
  drivers() {
    return this.subs.driversForPicker();
  }

  @Patch('settings')
  async updateSettings(@Req() req: any, @Body() dto: SubscriptionSettingsDto) {
    const before = await this.subs.getSettings();
    const after = await this.subs.updateSettings({ feeKz: dto.feeKz, periodDays: dto.periodDays, enabled: dto.enabled });
    await this.audit.record({
      adminId: req.user.adminId, adminEmail: req.user.email, action: 'subscription_settings_changed',
      targetType: 'platform', targetId: 'driver_subscription', details: { before, after },
    });
    return after;
  }

  @Post('drivers/:id/grant')
  async grant(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: GrantSubscriptionDto) {
    const out = await this.subs.grant(id, dto.days);
    await this.audit.record({
      adminId: req.user.adminId, adminEmail: req.user.email, action: 'driver_subscription_granted',
      targetType: 'driver', targetId: id, details: { days: dto.days },
    });
    return out;
  }
}