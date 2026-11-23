import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PARAM_SPECS, getParam, setParamCache } from '../../common/platform-params';

@Injectable()
export class PlatformParamsService implements OnModuleInit {
  private readonly logger = new Logger('PlatformParams');
  constructor(private readonly db: DataSource) {}

  async onModuleInit() {
    await this.db.query(`
      CREATE TABLE IF NOT EXISTS platform_params (
        key varchar(60) PRIMARY KEY,
        value double precision NOT NULL,
        "updatedAt" timestamptz NOT NULL DEFAULT now()
      )`);
    const rows: Array<{ key: string; value: number }> = await this.db.query(`SELECT key, value FROM platform_params`);
    for (const r of rows) setParamCache(r.key, Number(r.value));
    this.logger.log('Parametros da plataforma prontos.');
  }

  list() {
    return PARAM_SPECS.map((s) => ({ ...s, value: getParam(s.key) }));
  }

  async update(values: Record<string, number>) {
    const clean: Array<[string, number]> = [];
    for (const [key, raw] of Object.entries(values ?? {})) {
      const spec = PARAM_SPECS.find((s) => s.key === key);
      if (!spec) throw new BadRequestException('Parametro desconhecido: ' + key);
      const v = Number(raw);
      if (!Number.isFinite(v) || v < spec.min || v > spec.max) {
        throw new BadRequestException(spec.label + ': valor entre ' + spec.min + ' e ' + spec.max + '.');
      }
      clean.push([key, v]);
    }
    for (const [key, v] of clean) {
      await this.db.query(
        `INSERT INTO platform_params (key, value, "updatedAt") VALUES ($1, $2, now())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, "updatedAt" = now()`,
        [key, v],
      );
      setParamCache(key, v);
    }
    return this.list();
  }
}