import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';

export const DESTINATION_KINDS = ['place', 'airport', 'beach', 'landmark', 'hotel', 'restaurant', 'culture'];

export interface DestinationInput {
  title: string;
  address: string;
  latitude: number;
  longitude: number;
  kind: string;
  active: boolean;
  sortOrder: number;
  photoUrl?: string | null;
}

// Locais reais de Luanda que ja estavam na app; so entram na primeira criacao da tabela.
const SEED: Array<[string, string, number, number, string, number]> = [
  ['Aeroporto 4 de Fevereiro', 'Luanda', -8.8584, 13.2312, 'airport', 1],
  ['Talatona', 'Talatona, Luanda', -8.9302, 13.1935, 'place', 2],
  ['Maianga', 'Maianga, Luanda', -8.8137, 13.2302, 'place', 3],
  ['Ilha de Luanda', 'Ilha do Cabo, Luanda', -8.7935, 13.2503, 'place', 4],
  ['Kilamba', 'Kilamba, Luanda', -8.9975, 13.2564, 'place', 5],
  ['Viana', 'Viana, Luanda', -8.9038, 13.3703, 'place', 6],
];

@Injectable()
export class DestinationsService implements OnModuleInit {
  private readonly logger = new Logger('Destinations');
  constructor(private readonly db: DataSource) {}

  async onModuleInit() {
    const existed = await this.db.query(`SELECT to_regclass('public.popular_destinations') AS t`);
    const fresh = !existed[0]?.t;
    await this.db.query(`
      CREATE TABLE IF NOT EXISTS popular_destinations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        title varchar(80) NOT NULL,
        address varchar(160) NOT NULL,
        latitude double precision NOT NULL,
        longitude double precision NOT NULL,
        kind varchar(20) NOT NULL DEFAULT 'place',
        active boolean NOT NULL DEFAULT true,
        "sortOrder" int NOT NULL DEFAULT 0,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now()
      )`);
    await this.db.query(`ALTER TABLE popular_destinations ADD COLUMN IF NOT EXISTS "photoUrl" varchar(500)`);
    if (fresh) {
      for (const [title, address, lat, lng, kind, order] of SEED) {
        await this.db.query(
          `INSERT INTO popular_destinations (title, address, latitude, longitude, kind, "sortOrder") VALUES ($1, $2, $3, $4, $5, $6)`,
          [title, address, lat, lng, kind, order],
        );
      }
    }
    this.logger.log('Tabela popular_destinations pronta.');
  }

  /** Publico (app do passageiro): so os ativos. */
  async list() {
    const rows = await this.db.query(
      `SELECT id, title, address, latitude, longitude, kind, "photoUrl" FROM popular_destinations WHERE active = true ORDER BY "sortOrder" ASC, title ASC`,
    );
    return rows.map((r: any) => ({
      id: r.id,
      title: r.title,
      address: r.address,
      kind: r.kind,
      photoUrl: r.photoUrl ?? null,
      coordinates: { latitude: Number(r.latitude), longitude: Number(r.longitude) },
    }));
  }

  private readonly searchCache = new Map<string, { at: number; data: any[] }>();
  private lastRemoteAt = 0;

  /** Pesquisa de locais: primeiro os destinos do painel, depois o OpenStreetMap (Nominatim) perto de Luanda, so Angola. */
  async search(q: string) {
    const term = String(q ?? '').trim().slice(0, 80);
    if (term.length < 3) return [];
    const key = term.toLowerCase();
    const hit = this.searchCache.get(key);
    if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.data;

    const like = '%' + term.replace(/[%_\\]/g, '') + '%';
    const local = await this.db.query(
      `SELECT id, title, address, latitude, longitude FROM popular_destinations WHERE active = true AND (title ILIKE $1 OR address ILIKE $1) ORDER BY "sortOrder" ASC LIMIT 5`,
      [like],
    );
    const out: any[] = local.map((r: any) => ({
      id: 'dest-' + r.id, title: r.title, address: r.address,
      coordinates: { latitude: Number(r.latitude), longitude: Number(r.longitude) }, source: 'AngoTour',
    }));

    let remoteOk = false;
    try {
      const wait = 1100 - (Date.now() - this.lastRemoteAt);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      this.lastRemoteAt = Date.now();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=ao&accept-language=pt&viewbox=12.9,-8.6,13.7,-9.3&q=' + encodeURIComponent(term);
      const res = await fetch(url, { headers: { 'User-Agent': 'AngoTourMobilidade/1.0' }, signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) {
        const rows: any[] = (await res.json()) as any[];
        remoteOk = true;
        for (const r of rows) {
          const lat = Number(r.lat);
          const lng = Number(r.lon);
          if (!isFinite(lat) || !isFinite(lng)) continue;
          const full = String(r.display_name ?? '');
          out.push({
            id: 'osm-' + r.place_id,
            title: String(r.name || full.split(',')[0] || term).trim(),
            address: full,
            coordinates: { latitude: lat, longitude: lng },
            source: 'OpenStreetMap',
          });
        }
      }
    } catch (e) {
      this.logger.warn('Pesquisa externa falhou: ' + (e as Error).message);
    }

    if (remoteOk) this.searchCache.set(key, { at: Date.now(), data: out });
    return out;
  }

  /** Nome do local a partir de coordenadas (OpenStreetMap), so Angola. label = null se nao houver nome util. */
  async reverse(lat: number, lng: number) {
    const none = { label: null as string | null, address: null as string | null };
    if (!isFinite(lat) || !isFinite(lng) || lat < -18.5 || lat > -4.2 || lng < 11.4 || lng > 24.1) return none;
    const key = 'r:' + lat.toFixed(4) + ',' + lng.toFixed(4);
    const hit = this.searchCache.get(key);
    if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.data[0];
    try {
      const wait = 1100 - (Date.now() - this.lastRemoteAt);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      this.lastRemoteAt = Date.now();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      const url = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=pt&lat=' + lat + '&lon=' + lng;
      const res = await fetch(url, { headers: { 'User-Agent': 'AngoTourMobilidade/1.0' }, signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return none;
      const j: any = await res.json();
      const a = j?.address ?? {};
      const first = a.road || j?.name || a.neighbourhood || a.pedestrian || '';
      const area = a.suburb || a.neighbourhood || a.city_district || a.quarter || a.city || a.town || '';
      const parts = [first, area].map((x: any) => String(x).trim()).filter(Boolean).filter((x: string, i: number, arr: string[]) => arr.indexOf(x) === i);
      const out = { label: parts.length ? parts.join(', ') : null, address: (j?.display_name as string) ?? null };
      this.searchCache.set(key, { at: Date.now(), data: [out] });
      return out;
    } catch (e) {
      this.logger.warn('Morada inversa falhou: ' + (e as Error).message);
      return none;
    }
  }

  adminList() {
    return this.db.query(
      `SELECT id, title, address, latitude, longitude, kind, active, "sortOrder", "photoUrl" FROM popular_destinations ORDER BY "sortOrder" ASC, title ASC`,
    );
  }

  async create(i: DestinationInput) {
    const rows = await this.db.query(
      `INSERT INTO popular_destinations (title, address, latitude, longitude, kind, active, "sortOrder", "photoUrl")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [i.title.trim(), i.address.trim(), i.latitude, i.longitude, i.kind, i.active, i.sortOrder, i.photoUrl?.trim() || null],
    );
    return { id: rows[0].id };
  }

  async update(id: string, i: DestinationInput) {
    const rows = await this.db.query(
      `UPDATE popular_destinations SET title = $2, address = $3, latitude = $4, longitude = $5, kind = $6, active = $7, "sortOrder" = $8, "photoUrl" = $9, "updatedAt" = now()
       WHERE id = $1 RETURNING id`,
      [id, i.title.trim(), i.address.trim(), i.latitude, i.longitude, i.kind, i.active, i.sortOrder, i.photoUrl?.trim() || null],
    );
    if (!rows[0]) throw new NotFoundException('Destino nao encontrado.');
    return { id };
  }

  async remove(id: string) {
    const rows = await this.db.query(`DELETE FROM popular_destinations WHERE id = $1 RETURNING id`, [id]);
    if (!rows[0]) throw new NotFoundException('Destino nao encontrado.');
    return { id };
  }
}