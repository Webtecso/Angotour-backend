import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';

export const PICKUP_KINDS = ['mall', 'fuel', 'landmark', 'hotel', 'other'];

export interface PickupInput {
  title: string;
  address: string;
  latitude: number;
  longitude: number;
  kind: string;
  active: boolean;
}

const NEARBY_KM = 1.5;

/** Ponto Seguro: pontos de recolha conhecidos e faceis de encontrar, geridos no painel. Nasce vazio. */
@Injectable()
export class PickupPointsService implements OnModuleInit {
  private readonly logger = new Logger('PickupPoints');
  constructor(private readonly db: DataSource) {}

  async onModuleInit() {
    await this.db.query(`
      CREATE TABLE IF NOT EXISTS pickup_points (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        title varchar(80) NOT NULL,
        address varchar(160) NOT NULL,
        latitude double precision NOT NULL,
        longitude double precision NOT NULL,
        kind varchar(20) NOT NULL DEFAULT 'other',
        active boolean NOT NULL DEFAULT true,
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )`);
    this.logger.log('Tabela pickup_points pronta.');
  }

  async nearby(lat: number, lng: number) {
    if (!isFinite(lat) || !isFinite(lng)) return [];
    const rows = await this.db.query(`SELECT id, title, address, latitude, longitude, kind FROM pickup_points WHERE active = true`);
    const rad = (d: number) => (d * Math.PI) / 180;
    return rows
      .map((r: any) => {
        const dLat = rad(Number(r.latitude) - lat);
        const dLng = rad(Number(r.longitude) - lng);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat)) * Math.cos(rad(Number(r.latitude))) * Math.sin(dLng / 2) ** 2;
        const km = 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
        return {
          id: r.id, title: r.title, address: r.address, kind: r.kind, distanceKm: Number(km.toFixed(2)),
          coordinates: { latitude: Number(r.latitude), longitude: Number(r.longitude) },
        };
      })
      .filter((p: any) => p.distanceKm <= NEARBY_KM)
      .sort((a: any, b: any) => a.distanceKm - b.distanceKm)
      .slice(0, 5);
  }

  adminList() {
    return this.db.query(`SELECT id, title, address, latitude, longitude, kind, active FROM pickup_points ORDER BY title ASC`);
  }

  async create(i: PickupInput) {
    const rows = await this.db.query(
      `INSERT INTO pickup_points (title, address, latitude, longitude, kind, active) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [i.title.trim(), i.address.trim(), i.latitude, i.longitude, i.kind, i.active],
    );
    return { id: rows[0].id };
  }

  async update(id: string, i: PickupInput) {
    const rows = await this.db.query(
      `UPDATE pickup_points SET title=$2, address=$3, latitude=$4, longitude=$5, kind=$6, active=$7 WHERE id=$1 RETURNING id`,
      [id, i.title.trim(), i.address.trim(), i.latitude, i.longitude, i.kind, i.active],
    );
    if (!rows[0]) throw new NotFoundException('Ponto nao encontrado.');
    return { id };
  }

  async remove(id: string) {
    const rows = await this.db.query(`DELETE FROM pickup_points WHERE id = $1 RETURNING id`, [id]);
    if (!rows[0]) throw new NotFoundException('Ponto nao encontrado.');
    return { id };
  }
}