import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { IsBoolean, IsIn, IsNumber, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { Roles } from '../admin-auth/roles.decorator';
import { RolesGuard } from '../admin-auth/roles.guard';
import { PICKUP_KINDS, PickupPointsService } from './pickup-points.service';

class PickupDto {
  @IsString() @MinLength(2) @MaxLength(80) title: string;
  @IsString() @MinLength(2) @MaxLength(160) address: string;
  @IsNumber() @Min(-90) @Max(90) latitude: number;
  @IsNumber() @Min(-180) @Max(180) longitude: number;
  @IsIn(PICKUP_KINDS) kind: string;
  @IsBoolean() active: boolean;
}

/** Passageiro (login): pontos de recolha seguros perto de uma posicao. */
@Controller('pickup-points')
export class PickupPointsPublicController {
  constructor(private readonly svc: PickupPointsService) {}

  @Get('nearby')
  @UseGuards(AuthGuard('jwt'))
  nearby(@Query('lat') lat: string, @Query('lng') lng: string) {
    return this.svc.nearby(Number(lat), Number(lng));
  }
}

/** Painel (operations): cria, edita e apaga pontos. Tudo fica na auditoria. */
@Controller('admin/pickup-points')
@UseGuards(AuthGuard('admin-jwt'), RolesGuard)
@Roles('operations')
export class PickupPointsAdminController {
  constructor(private readonly svc: PickupPointsService, private readonly audit: AdminAuditService) {}

  @Get() list() { return this.svc.adminList(); }

  @Post()
  async create(@Req() req: any, @Body() dto: PickupDto) {
    const r = await this.svc.create(dto);
    await this.audit.record({ adminId: req.user.adminId, adminEmail: req.user.email, action: 'pickup_point_created', targetType: 'pickup_point', targetId: r.id, details: { after: dto } });
    return r;
  }

  @Patch(':id')
  async update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PickupDto) {
    const r = await this.svc.update(id, dto);
    await this.audit.record({ adminId: req.user.adminId, adminEmail: req.user.email, action: 'pickup_point_updated', targetType: 'pickup_point', targetId: id, details: { after: dto } });
    return r;
  }

  @Delete(':id')
  async remove(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.svc.remove(id);
    await this.audit.record({ adminId: req.user.adminId, adminEmail: req.user.email, action: 'pickup_point_deleted', targetType: 'pickup_point', targetId: id, details: {} });
    return r;
  }
}