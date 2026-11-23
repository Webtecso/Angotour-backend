import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { IsBoolean, IsIn, IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { Roles } from '../admin-auth/roles.decorator';
import { RolesGuard } from '../admin-auth/roles.guard';
import { REWARD_CATEGORIES, RewardsService } from './rewards.service';

class RewardDto {
  @IsString() @MinLength(3) @MaxLength(160)
  title: string;

  @IsString() @MaxLength(300)
  description: string;

  @IsInt() @Min(1) @Max(1000000)
  costPoints: number;

  @IsIn(REWARD_CATEGORIES)
  category: string;

  @IsBoolean()
  active: boolean;
}

/** Painel (operations): cria, edita e ativa/desativa recompensas. Cada alteracao fica na auditoria. */
@Controller('admin/rewards')
@UseGuards(AuthGuard('admin-jwt'), RolesGuard)
@Roles('operations')
export class AdminRewardsController {
  constructor(private readonly rewards: RewardsService, private readonly audit: AdminAuditService) {}

  @Get()
  list() {
    return this.rewards.adminList();
  }

  @Post()
  async create(@Req() req: any, @Body() dto: RewardDto) {
    const r = await this.rewards.adminCreate(dto);
    await this.audit.record({
      adminId: req.user.adminId, adminEmail: req.user.email, action: 'reward_created',
      targetType: 'reward', targetId: r.id, details: { after: dto },
    });
    return r;
  }

  @Patch(':id')
  async update(@Req() req: any, @Param('id') id: string, @Body() dto: RewardDto) {
    const r = await this.rewards.adminUpdate(id, dto);
    await this.audit.record({
      adminId: req.user.adminId, adminEmail: req.user.email, action: 'reward_updated',
      targetType: 'reward', targetId: id, details: { after: dto },
    });
    return r;
  }
}