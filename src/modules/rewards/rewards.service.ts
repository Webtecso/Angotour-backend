import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RewardRedemption } from './entities/reward-redemption.entity';

export const REWARD_CATEGORIES = ['hotel', 'restaurante', 'experiencia', 'desconto'];

export interface RewardInput {
  title: string;
  description: string;
  costPoints: number;
  category: string;
  active: boolean;
}

function makeCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `AT-${s}`;
}

/**
 * Catalogo de recompensas editavel no admin (tabela rewards_catalog). Nasce vazio:
 * so aparecem recompensas que o admin criar e ativar. Cada resgate desconta pontos
 * e gera um codigo que o parceiro valida.
 */
@Injectable()
export class RewardsService implements OnModuleInit {
  private readonly logger = new Logger('Rewards');

  constructor(
    @InjectRepository(RewardRedemption)
    private readonly repo: Repository<RewardRedemption>,
  ) {}

  async onModuleInit() {
    await this.repo.manager.query(`
      CREATE TABLE IF NOT EXISTS rewards_catalog (
        id varchar(20) PRIMARY KEY DEFAULT ('r' || substr(md5(random()::text), 1, 8)),
        title varchar(160) NOT NULL,
        description varchar(300) NOT NULL DEFAULT '',
        "costPoints" int NOT NULL CHECK ("costPoints" > 0),
        category varchar(20) NOT NULL,
        active boolean NOT NULL DEFAULT true,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now()
      )`);
    this.logger.log('Tabela rewards_catalog pronta.');
  }

  async list(userId: string) {
    const redeemed = await this.repo.find({ where: { userId }, order: { createdAt: 'DESC' } });
    const catalog = await this.repo.manager.query(
      `SELECT id, title, description, "costPoints", category FROM rewards_catalog WHERE active = true ORDER BY "costPoints" ASC, title ASC`,
    );
    return { catalog, redeemed };
  }

  /** Transacao: bloqueia a linha de pontos, confirma saldo, desconta e regista o voucher. */
  async redeem(userId: string, rewardId: string) {
    return this.repo.manager.transaction(async (m) => {
      const found = await m.query(
        `SELECT id, title, "costPoints" FROM rewards_catalog WHERE id = $1 AND active = true`,
        [rewardId],
      );
      const reward = found[0];
      if (!reward) throw new NotFoundException('Recompensa nao encontrada ou indisponivel.');
      const cost = Number(reward.costPoints);

      const rows = await m.query(`SELECT "angoPoints" FROM user_profiles WHERE "userId" = $1 FOR UPDATE`, [userId]);
      const points = Number(rows[0]?.angoPoints ?? 0);
      if (points < cost) throw new BadRequestException('Pontos insuficientes.');

      await m.query(`UPDATE user_profiles SET "angoPoints" = "angoPoints" - $2 WHERE "userId" = $1`, [userId, cost]);
      const redemption = await m.save(
        m.create(RewardRedemption, {
          userId,
          rewardId: reward.id,
          title: reward.title,
          costPoints: cost,
          code: makeCode(),
        }),
      );
      return { redemption, angoPoints: points - cost };
    });
  }

  // ---------- admin ----------
  async adminList() {
    const rewards = await this.repo.manager.query(
      `SELECT id, title, description, "costPoints", category, active FROM rewards_catalog ORDER BY active DESC, "costPoints" ASC, title ASC`,
    );
    const redemptions = await this.repo.manager.query(
      `SELECT r.id, r."rewardId", r.title, r."costPoints", r.code, r."createdAt", u."fullName", u.phone
       FROM reward_redemptions r LEFT JOIN users u ON u.id = r."userId"
       ORDER BY r."createdAt" DESC LIMIT 50`,
    );
    return { rewards, redemptions };
  }

  async adminCreate(input: RewardInput) {
    const rows = await this.repo.manager.query(
      `INSERT INTO rewards_catalog (title, description, "costPoints", category, active)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, title, description, "costPoints", category, active`,
      [input.title.trim(), input.description.trim(), input.costPoints, input.category, input.active],
    );
    return rows[0];
  }

  async adminUpdate(id: string, input: RewardInput) {
    const rows = await this.repo.manager.query(
      `UPDATE rewards_catalog SET title = $2, description = $3, "costPoints" = $4, category = $5, active = $6, "updatedAt" = now()
       WHERE id = $1 RETURNING id, title, description, "costPoints", category, active`,
      [id, input.title.trim(), input.description.trim(), input.costPoints, input.category, input.active],
    );
    if (!rows[0]) throw new NotFoundException('Recompensa nao encontrada.');
    return rows[0];
  }
}