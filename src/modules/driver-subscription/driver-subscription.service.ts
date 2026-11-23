import { ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DriverWalletService } from '../driver-wallet/driver-wallet.service';
import { getCommissionRate } from '../../common/platform-config';

const DAY_MS = 86400000;

export interface SubscriptionSettings {
  feeKz: number;
  periodDays: number;
  enabled: boolean;
}

const DEFAULTS: SubscriptionSettings = { feeKz: 30000, periodDays: 30, enabled: true };

/**
 * AngoTour Subscription: o motorista paga a mensalidade pela carteira e fica com 0%
 * de comissao durante o periodo. Preco, duracao e ativacao sao definicoes editaveis
 * no admin (tabela driver_subscription_settings). A subscricao esta ativa enquanto
 * periodEnd > agora. Renovacao e sempre manual: nunca ha debitos automaticos.
 */
@Injectable()
export class DriverSubscriptionService implements OnModuleInit {
  private readonly logger = new Logger('DriverSubscription');

  constructor(
    private readonly db: DataSource,
    private readonly wallet: DriverWalletService,
  ) {}

  async onModuleInit() {
    await this.db.query(`
      CREATE TABLE IF NOT EXISTS driver_subscriptions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "driverId" uuid NOT NULL,
        "feeKz" int NOT NULL,
        "periodStart" timestamptz NOT NULL,
        "periodEnd" timestamptz NOT NULL,
        source varchar(10) NOT NULL DEFAULT 'paid' CHECK (source IN ('paid','granted')),
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )`);
    await this.db.query(
      `CREATE INDEX IF NOT EXISTS driver_subscriptions_driver_idx ON driver_subscriptions ("driverId", "periodEnd")`,
    );
    await this.db.query(`
      CREATE TABLE IF NOT EXISTS driver_subscription_settings (
        id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        "feeKz" int NOT NULL,
        "periodDays" int NOT NULL,
        enabled boolean NOT NULL DEFAULT true,
        "updatedAt" timestamptz NOT NULL DEFAULT now()
      )`);
    // Valor inicial: SUBSCRIPTION_FEE_KZ (se existir) ou 30 000 Kz. Depois so o admin altera.
    const envFee = Number(process.env.SUBSCRIPTION_FEE_KZ);
    const seedFee = Number.isFinite(envFee) && envFee > 0 ? Math.round(envFee) : DEFAULTS.feeKz;
    await this.db.query(
      `INSERT INTO driver_subscription_settings (id, "feeKz", "periodDays", enabled) VALUES (1, $1, $2, true) ON CONFLICT (id) DO NOTHING`,
      [seedFee, DEFAULTS.periodDays],
    );
    this.logger.log('Tabelas de subscricao prontas.');
  }

  async getSettings(): Promise<SubscriptionSettings> {
    const rows = await this.db.query(`SELECT "feeKz", "periodDays", enabled FROM driver_subscription_settings WHERE id = 1`);
    const r = rows[0];
    return r ? { feeKz: Number(r.feeKz), periodDays: Number(r.periodDays), enabled: !!r.enabled } : { ...DEFAULTS };
  }

  async updateSettings(input: SubscriptionSettings): Promise<SubscriptionSettings> {
    await this.db.query(
      `INSERT INTO driver_subscription_settings (id, "feeKz", "periodDays", enabled, "updatedAt") VALUES (1, $1, $2, $3, now())
       ON CONFLICT (id) DO UPDATE SET "feeKz" = EXCLUDED."feeKz", "periodDays" = EXCLUDED."periodDays", enabled = EXCLUDED.enabled, "updatedAt" = now()`,
      [input.feeKz, input.periodDays, input.enabled],
    );
    return this.getSettings();
  }

  private async activeUntil(driverId: string): Promise<Date | null> {
    const rows = await this.db.query(
      `SELECT MAX("periodEnd") AS e FROM driver_subscriptions WHERE "driverId" = $1 AND "periodEnd" > now()`,
      [driverId],
    );
    return rows[0]?.e ? new Date(rows[0].e) : null;
  }

  async status(driverId: string) {
    const until = await this.activeUntil(driverId);
    const planRows = await this.db.query(`SELECT "commissionPlan" FROM drivers WHERE id = $1`, [driverId]);
    let plan: string = planRows[0]?.commissionPlan ?? 'economy';
    if (plan === 'subscription' && !until) {
      await this.db.query(`UPDATE drivers SET "commissionPlan" = 'economy' WHERE id = $1 AND "commissionPlan" = 'subscription'`, [driverId]);
      plan = 'economy';
    }
    const { availableKz } = await this.wallet.balances(driverId);
    const { feeKz, periodDays, enabled } = await this.getSettings();
    const history = await this.db.query(
      `SELECT id, "feeKz", "periodStart", "periodEnd", source, "createdAt" FROM driver_subscriptions WHERE "driverId" = $1 ORDER BY "createdAt" DESC LIMIT 12`,
      [driverId],
    );
    return {
      plan,
      active: !!until,
      enabled,
      periodEnd: until,
      daysLeft: until ? Math.max(0, Math.ceil((until.getTime() - Date.now()) / DAY_MS)) : 0,
      feeKz,
      periodDays,
      availableKz,
      canAfford: availableKz >= feeKz,
      breakEvenGrossKz: Math.round(feeKz / Math.max(getCommissionRate(), 0.01)),
      history,
    };
  }

  /** Paga (ou renova) pela carteira. Renovar antes de expirar estende a partir do fim atual. */
  async subscribe(driverId: string) {
    const { feeKz: fee, periodDays, enabled } = await this.getSettings();
    if (!enabled) throw new ForbiddenException('As novas subscricoes estao temporariamente desativadas.');
    const runner = this.db.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await runner.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [driverId]);
      const { availableKz } = await this.wallet.balances(driverId);
      if (availableKz < fee) {
        throw new HttpException(
          `Saldo insuficiente. A mensalidade e ${fee} Kz e tens ${availableKz} Kz disponiveis. Carrega a carteira.`,
          HttpStatus.PAYMENT_REQUIRED,
        );
      }
      const cur = await runner.query(
        `SELECT MAX("periodEnd") AS e FROM driver_subscriptions WHERE "driverId" = $1 AND "periodEnd" > now()`,
        [driverId],
      );
      const start = cur[0]?.e ? new Date(cur[0].e) : new Date();
      const end = new Date(start.getTime() + periodDays * DAY_MS);
      await runner.query(
        `INSERT INTO driver_subscriptions ("driverId", "feeKz", "periodStart", "periodEnd", source) VALUES ($1, $2, $3, $4, 'paid')`,
        [driverId, fee, start, end],
      );
      await runner.query(`UPDATE drivers SET "commissionPlan" = 'subscription' WHERE id = $1`, [driverId]);
      await runner.commitTransaction();
    } catch (e) {
      await runner.rollbackTransaction();
      throw e;
    } finally {
      await runner.release();
    }
    return this.status(driverId);
  }

  /** Admin: concede dias sem custo (promocao, compensacao). */
  async grant(driverId: string, days: number) {
    const exists = await this.db.query(`SELECT id FROM drivers WHERE id = $1`, [driverId]);
    if (!exists[0]) throw new NotFoundException('Motorista nao encontrado.');
    const cur = await this.activeUntil(driverId);
    const start = cur ?? new Date();
    const end = new Date(start.getTime() + days * DAY_MS);
    await this.db.query(
      `INSERT INTO driver_subscriptions ("driverId", "feeKz", "periodStart", "periodEnd", source) VALUES ($1, 0, $2, $3, 'granted')`,
      [driverId, start, end],
    );
    await this.db.query(`UPDATE drivers SET "commissionPlan" = 'subscription' WHERE id = $1`, [driverId]);
    return { driverId, periodEnd: end, days };
  }

  async driversForPicker() {
    return this.db.query(`SELECT id, "fullName", phone, "commissionPlan" FROM drivers ORDER BY "fullName" ASC LIMIT 500`);
  }

  async adminOverview() {
    const settings = await this.getSettings();
    const active = await this.db.query(
      `SELECT * FROM (
         SELECT DISTINCT ON (s."driverId") s."driverId", d."fullName", d.phone, s."feeKz", s."periodStart", s."periodEnd", s.source
         FROM driver_subscriptions s JOIN drivers d ON d.id = s."driverId"
         WHERE s."periodEnd" > now()
         ORDER BY s."driverId", s."periodEnd" DESC
       ) t ORDER BY t."periodEnd" ASC`,
    );
    const rev = await this.db.query(
      `SELECT COALESCE(SUM("feeKz"),0)::int AS total FROM driver_subscriptions WHERE source = 'paid' AND "createdAt" >= date_trunc('month', now())`,
    );
    return { ...settings, revenueMonthKz: Number(rev[0]?.total ?? 0), active };
  }
}