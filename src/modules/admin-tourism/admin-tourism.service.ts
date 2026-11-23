import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { getParam } from '../../common/platform-params';

@Injectable()
export class AdminTourismService {
  constructor(private readonly db: DataSource) {}

  async list() {
    const rows = await this.db.query(
      `SELECT d.id, d."fullName", d.phone, d.rating, d.status::text AS status,
              t.languages, t."trainingCompleted", t.active
       FROM drivers d
       LEFT JOIN driver_tourism t ON t."driverId"::text = d.id::text
       ORDER BY t."trainingCompleted" DESC NULLS LAST, d."fullName" ASC
       LIMIT 500`,
    );
    const minLangs = getParam('minTourismLanguages');
    const minRating = getParam('minTourismRating');
    return {
      requirements: { minLanguages: minLangs, minRating },
      drivers: rows.map((r: any) => {
        const languages = String(r.languages || '').split(',').filter(Boolean);
        const rating = Number(r.rating ?? 0);
        const trained = !!r.trainingCompleted;
        const eligible = trained && languages.length >= minLangs && rating >= minRating;
        return {
          id: r.id, fullName: r.fullName, phone: r.phone, rating, status: r.status,
          languages, trainingCompleted: trained, eligible, active: !!r.active && eligible,
        };
      }),
    };
  }

  async setTraining(driverId: string, completed: boolean) {
    const d = await this.db.query(`SELECT id FROM drivers WHERE id = $1`, [driverId]);
    if (!d[0]) throw new NotFoundException('Motorista nao encontrado.');
    await this.db.query(`INSERT INTO driver_tourism ("driverId") VALUES ($1) ON CONFLICT DO NOTHING`, [driverId]);
    await this.db.query(
      `UPDATE driver_tourism
       SET "trainingCompleted" = $2, active = CASE WHEN $2 THEN active ELSE false END, "updatedAt" = now()
       WHERE "driverId" = $1`,
      [driverId, completed],
    );
    return { id: driverId, trainingCompleted: completed };
  }
}