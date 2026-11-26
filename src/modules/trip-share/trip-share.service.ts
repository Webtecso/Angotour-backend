import { ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { randomBytes } from 'crypto';

/**
 * "Vai Comigo": link publico (sem login) para acompanhar uma viagem em tempo real.
 * O token e aleatorio (32 hex), expira e so mostra o minimo: primeiro nome do motorista,
 * veiculo, matricula, posicao e estado. Nunca mostra preco, telefones nem dados do passageiro.
 */
@Injectable()
export class TripShareService implements OnModuleInit {
  private readonly logger = new Logger('TripShare');
  constructor(private readonly db: DataSource) {}

  async onModuleInit() {
    await this.db.query(`CREATE TABLE IF NOT EXISTS trip_shares (
      token varchar(64) PRIMARY KEY,
      "tripId" uuid NOT NULL,
      "createdBy" uuid NOT NULL,
      "createdAt" timestamptz NOT NULL DEFAULT now(),
      "expiresAt" timestamptz NOT NULL
    )`);
    await this.db.query(`CREATE INDEX IF NOT EXISTS idx_trip_shares_trip ON trip_shares ("tripId")`);
    this.logger.log('Tabela trip_shares pronta.');
  }

  async create(userId: string, tripId: string, baseUrl: string) {
    const t = await this.db.query(`SELECT id, status FROM trips WHERE id = $1 AND "passengerId" = $2`, [tripId, userId]);
    if (!t[0]) throw new ForbiddenException('Viagem nao encontrada.');
    if (t[0].status === 'cancelled') throw new ForbiddenException('Esta viagem foi cancelada.');
    const base = baseUrl.replace(/\/+$/, '');
    const old = await this.db.query(
      `SELECT token FROM trip_shares WHERE "tripId" = $1 AND "expiresAt" > now() ORDER BY "createdAt" DESC LIMIT 1`,
      [tripId],
    );
    if (old[0]) return { token: old[0].token, url: base + '/share/' + old[0].token };
    const token = randomBytes(16).toString('hex');
    await this.db.query(
      `INSERT INTO trip_shares (token, "tripId", "createdBy", "expiresAt") VALUES ($1, $2, $3, now() + interval '24 hours')`,
      [token, tripId, userId],
    );
    return { token, url: base + '/share/' + token };
  }

  async view(token: string) {
    if (!/^[a-f0-9]{16,64}$/.test(String(token ?? ''))) throw new NotFoundException('Link invalido.');
    const s = await this.db.query(`SELECT "tripId", "expiresAt" FROM trip_shares WHERE token = $1`, [token]);
    if (!s[0] || new Date(s[0].expiresAt).getTime() < Date.now()) throw new NotFoundException('Link expirado ou invalido.');
    const t = await this.db.query(
      `SELECT status, "etaMinutes", origin, destination, "categoryId"::text AS category, "driverId", "completedAt"
       FROM trips WHERE id = $1`,
      [s[0].tripId],
    );
    if (!t[0]) throw new NotFoundException('Viagem nao encontrada.');
    const trip = t[0];
    const ended = trip.status === 'completed' || trip.status === 'cancelled';
    // Depois de terminada, o link deixa de funcionar passadas 2 horas.
    if (ended && trip.completedAt && Date.now() - new Date(trip.completedAt).getTime() > 2 * 3600 * 1000) {
      throw new NotFoundException('Esta viagem ja terminou.');
    }

    let driver: any = null;
    if (trip.driverId && !ended) {
      const d = await this.db.query(
        `SELECT "fullName", rating, ST_Y("currentLocation"::geometry) AS lat, ST_X("currentLocation"::geometry) AS lng FROM drivers WHERE id = $1`,
        [trip.driverId],
      );
      const v = await this.db.query(`SELECT to_jsonb(v) AS row FROM vehicles v WHERE v."driverId" = $1 AND v.status = 'approved' LIMIT 1`, [trip.driverId]);
      const vr: any = v[0]?.row ?? {};
      const pick = (...keys: string[]) => { for (const k of keys) if (vr[k]) return String(vr[k]); return ''; };
      driver = {
        firstName: String(d[0]?.fullName ?? '').trim().split(/\s+/)[0] || 'Motorista',
        rating: d[0]?.rating != null ? Number(d[0].rating) : null,
        lat: d[0]?.lat != null ? Number(d[0].lat) : null,
        lng: d[0]?.lng != null ? Number(d[0].lng) : null,
        plate: pick('plate', 'licensePlate', 'plateNumber', 'matricula'),
        vehicle: [pick('brand', 'make'), pick('model')].filter(Boolean).join(' '),
        color: pick('color', 'colour', 'cor'),
      };
    }
    const pt = (p: any) => (p ? { label: String(p.label ?? ''), latitude: Number(p.latitude), longitude: Number(p.longitude) } : null);
    return {
      status: trip.status,
      ended,
      category: trip.category,
      etaMinutes: trip.etaMinutes,
      origin: pt(trip.origin),
      destination: pt(trip.destination),
      driver,
      updatedAt: new Date().toISOString(),
    };
  }
}
