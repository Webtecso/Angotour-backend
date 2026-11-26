export interface ParamSpec { key: ParamKey; label: string; unit: string; min: number; max: number; def: number }

const KEYS = [
  'minOperatingBalanceKz', 'fuelCostPerKmKz', 'proRatePercent', 'matchRadiusKm',
  'boardingMaxAttempts', 'boardingLockMinutes', 'scheduleAssignWindowMin', 'reservationGraceMin',
  'penaltyDays', 'dailyGoalKz', 'minTourismRating', 'minTourismLanguages',
  'eliteSilverTrips', 'eliteSilverRating', 'eliteGoldTrips', 'eliteGoldRating',
] as const;
export type ParamKey = (typeof KEYS)[number];

/** Valores por omissao = os que estavam fixos no codigo. So o admin os altera depois. */
export const PARAM_SPECS: ParamSpec[] = [
  { key: 'minOperatingBalanceKz', label: 'Saldo minimo do motorista para receber corridas', unit: 'Kz', min: 0, max: 1000000, def: 2000 },
  { key: 'fuelCostPerKmKz', label: 'Combustivel de referencia (simulador de ganhos)', unit: 'Kz/km', min: 0, max: 10000, def: 120 },
  { key: 'proRatePercent', label: 'Comissao do plano Pro', unit: '%', min: 0, max: 50, def: 8 },
  { key: 'matchRadiusKm', label: 'Raio de procura de motoristas', unit: 'km', min: 1, max: 200, def: 30 },
  { key: 'boardingMaxAttempts', label: 'Tentativas de codigo de embarque', unit: 'tentativas', min: 1, max: 20, def: 5 },
  { key: 'boardingLockMinutes', label: 'Bloqueio apos falhar o codigo', unit: 'min', min: 1, max: 1440, def: 10 },
  { key: 'scheduleAssignWindowMin', label: 'Janela de atribuicao de reservas (antes da hora)', unit: 'min', min: 1, max: 1440, def: 20 },
  { key: 'reservationGraceMin', label: 'Tolerancia do motorista depois da hora da reserva', unit: 'min', min: 1, max: 240, def: 10 },
  { key: 'penaltyDays', label: 'Duracao da penalizacao por falta a reserva', unit: 'dias', min: 1, max: 365, def: 7 },
  { key: 'dailyGoalKz', label: 'Meta diaria do motorista', unit: 'Kz', min: 0, max: 10000000, def: 20000 },
  { key: 'minTourismRating', label: 'Avaliacao minima para o perfil turistico', unit: 'estrelas', min: 0, max: 5, def: 4.7 },
  { key: 'minTourismLanguages', label: 'Idiomas minimos para o perfil turistico', unit: 'idiomas', min: 0, max: 10, def: 2 },
  { key: 'eliteSilverTrips', label: 'Elite Prata: viagens concluidas minimas', unit: 'viagens', min: 1, max: 100000, def: 50 },
  { key: 'eliteSilverRating', label: 'Elite Prata: avaliacao minima', unit: 'estrelas', min: 0, max: 5, def: 4.7 },
  { key: 'eliteGoldTrips', label: 'Elite Ouro: viagens concluidas minimas', unit: 'viagens', min: 1, max: 100000, def: 200 },
  { key: 'eliteGoldRating', label: 'Elite Ouro: avaliacao minima', unit: 'estrelas', min: 0, max: 5, def: 4.85 },
];

const cache = new Map<string, number>();

export function getParam(key: ParamKey): number {
  const v = cache.get(key);
  if (v !== undefined) return v;
  return PARAM_SPECS.find((s) => s.key === key)!.def;
}

export function setParamCache(key: string, value: number): void {
  cache.set(key, value);
}