import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { IsBoolean } from 'class-validator';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { Roles } from '../admin-auth/roles.decorator';
import { RolesGuard } from '../admin-auth/roles.guard';
import { AdminTourismService } from './admin-tourism.service';

class TrainingDto {
  @IsBoolean()
  completed: boolean;
}

/** Painel (operations): marca ou retira a formacao turistica dos motoristas. Fica na auditoria. */
@Controller('admin/tourism')
@UseGuards(AuthGuard('admin-jwt'), RolesGuard)
@Roles('operations')
export class AdminTourismController {
  constructor(private readonly tourism: AdminTourismService, private readonly audit: AdminAuditService) {}

  @Get()
  list() {
    return this.tourism.list();
  }

  @Patch('drivers/:id/training')
  async training(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TrainingDto) {
    const r = await this.tourism.setTraining(id, dto.completed);
    await this.audit.record({
      adminId: req.user.adminId, adminEmail: req.user.email, action: 'tourism_training_set',
      targetType: 'driver', targetId: id, details: { completed: dto.completed },
    });
    return r;
  }
}