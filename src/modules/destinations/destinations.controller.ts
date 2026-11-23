import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { Roles } from '../admin-auth/roles.decorator';
import { RolesGuard } from '../admin-auth/roles.guard';
import { DESTINATION_KINDS, DestinationsService } from './destinations.service';

class DestinationDto {
  @IsString() @MinLength(2) @MaxLength(80)
  title: string;

  @IsString() @MinLength(2) @MaxLength(160)
  address: string;

  @IsNumber() @Min(-90) @Max(90)
  latitude: number;

  @IsNumber() @Min(-180) @Max(180)
  longitude: number;

  @IsIn(DESTINATION_KINDS)
  kind: string;

  @IsBoolean()
  active: boolean;

  @IsInt() @Min(0) @Max(9999)
  sortOrder: number;

  @IsOptional() @IsString() @MaxLength(500) @Matches(/^https?:\/\//i, { message: 'A foto tem de ser um endereco http(s).' })
  photoUrl?: string;
}

/** Publico: destinos ativos para a app do passageiro. */
@Controller('destinations')
export class DestinationsPublicController {
  constructor(private readonly destinations: DestinationsService) {}

  @Get()
  list() {
    return this.destinations.list();
  }

  /** Pesquisa de locais para a app do passageiro (exige login, para nao ser um proxy aberto). */
  @Get('search')
  @UseGuards(AuthGuard('jwt'))
  search(@Query('q') q: string) {
    return this.destinations.search(q);
  }

  /** Nome do local a partir de coordenadas (para o pin do mapa). */
  @Get('reverse')
  @UseGuards(AuthGuard('jwt'))
  reverse(@Query('lat') lat: string, @Query('lng') lng: string) {
    return this.destinations.reverse(Number(lat), Number(lng));
  }
}

/** Painel (operations): cria, edita e apaga destinos. Tudo fica na auditoria. */
@Controller('admin/destinations')
@UseGuards(AuthGuard('admin-jwt'), RolesGuard)
@Roles('operations')
export class DestinationsAdminController {
  constructor(private readonly destinations: DestinationsService, private readonly audit: AdminAuditService) {}

  @Get()
  list() {
    return this.destinations.adminList();
  }

  @Post()
  async create(@Req() req: any, @Body() dto: DestinationDto) {
    const r = await this.destinations.create(dto);
    await this.audit.record({
      adminId: req.user.adminId, adminEmail: req.user.email, action: 'destination_created',
      targetType: 'destination', targetId: r.id, details: { after: dto },
    });
    return r;
  }

  @Patch(':id')
  async update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DestinationDto) {
    const r = await this.destinations.update(id, dto);
    await this.audit.record({
      adminId: req.user.adminId, adminEmail: req.user.email, action: 'destination_updated',
      targetType: 'destination', targetId: id, details: { after: dto },
    });
    return r;
  }

  @Delete(':id')
  async remove(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.destinations.remove(id);
    await this.audit.record({
      adminId: req.user.adminId, adminEmail: req.user.email, action: 'destination_deleted',
      targetType: 'destination', targetId: id, details: {},
    });
    return r;
  }
}