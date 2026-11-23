import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { Roles } from '../admin-auth/roles.decorator';
import { RolesGuard } from '../admin-auth/roles.guard';
import { PlatformParamsService } from './platform-params.service';

@Controller('admin/platform-params')
@UseGuards(AuthGuard('admin-jwt'), RolesGuard)
@Roles('operations')
export class PlatformParamsController {
  constructor(private readonly params: PlatformParamsService, private readonly audit: AdminAuditService) {}

  @Get()
  list() { return this.params.list(); }

  @Patch()
  async update(@Req() req: any, @Body('values') values: Record<string, number>) {
    const before = Object.fromEntries(this.params.list().map((p) => [p.key, p.value]));
    const after = await this.params.update(values);
    await this.audit.record({
      adminId: req.user.adminId, adminEmail: req.user.email, action: 'platform_params_changed',
      targetType: 'platform', targetId: 'platform_params', details: { before, changed: values },
    });
    return after;
  }
}