import { Controller, Get, Param, ParseUUIDPipe, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Response } from 'express';
import { TripShareService } from './trip-share.service';
import { SHARE_PAGE_HTML } from './trip-share.page';

/** Publico: pagina e dados do link "Vai Comigo". */
@Controller('share')
export class TripSharePublicController {
  constructor(private readonly svc: TripShareService) {}

  @Get(':token')
  page(@Res() res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.type('html').send(SHARE_PAGE_HTML);
  }

  @Get(':token/data')
  data(@Param('token') token: string, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    return this.svc.view(token);
  }
}

/** Passageiro (login): cria o link da propria viagem. */
@Controller('trips')
@UseGuards(AuthGuard('jwt'))
export class TripShareCreateController {
  constructor(private readonly svc: TripShareService) {}

  @Post(':id/share')
  create(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    const base = process.env.PUBLIC_BASE_URL || req.protocol + '://' + req.get('host');
    return this.svc.create(req.user.userId, id, base);
  }
}
