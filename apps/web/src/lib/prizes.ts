import type { PrizeRarity, PrizeSummary } from '@lagarra/protocol';

export type PrizeKind =
  | 'gacha-capsule'
  | 'cyber-bear'
  | 'lucky-star'
  | 'neon-ramen'
  | 'pixel-heart'
  | 'golden-crown';

export interface PrizeArchetype {
  kind: PrizeKind;
  nameEn: string;
  nameEs: string;
  rarity: PrizeRarity;
  color: string;
  accentColor: string;
  radius: number;
  modelUrl?: string;
  textureUrl?: string;
}

export interface PrizeInstance extends PrizeArchetype {
  id: string;
  initialPosition: [number, number, number];
  initialRotation: [number, number, number];
}

export const PRIZE_ARCHETYPES: PrizeArchetype[] = [
  {
    kind: 'gacha-capsule',
    nameEn: 'Prize Capsule',
    nameEs: 'Cápsula Sorpresa',
    rarity: 'common',
    color: '#ef4444',
    accentColor: '#facc15',
    radius: 0.195,
  },
  {
    kind: 'cyber-bear',
    nameEn: 'Plush Bear',
    nameEs: 'Osito Peluche',
    rarity: 'rare',
    color: '#d97706',
    accentColor: '#fef3c7',
    radius: 0.205,
  },
  {
    kind: 'lucky-star',
    nameEn: 'Arcade Star',
    nameEs: 'Estrella Dorada',
    rarity: 'rare',
    color: '#f59e0b',
    accentColor: '#fde68a',
    radius: 0.195,
  },
  {
    kind: 'neon-ramen',
    nameEn: 'Ramen Cup',
    nameEs: 'Taza de Ramen',
    rarity: 'epic',
    color: '#dc2626',
    accentColor: '#fef08a',
    radius: 0.195,
  },
  {
    kind: 'pixel-heart',
    nameEn: 'Ruby Heart',
    nameEs: 'Corazón Rubí',
    rarity: 'epic',
    color: '#e11d48',
    accentColor: '#ffe4e6',
    radius: 0.195,
  },
  {
    kind: 'golden-crown',
    nameEn: 'Royal Crown',
    nameEs: 'Corona Real',
    rarity: 'legendary',
    color: '#eab308',
    accentColor: '#dc2626',
    radius: 0.205,
  },
];

let nextBatchCounter = 0;

/**
 * Generates a dense, non-overlapping 3D lattice of 62 prizes filling the entire
 * playfield pit right up to the chute divider height under Rapier gravity.
 */
export function createInitialPrizeBatch(): PrizeInstance[] {
  nextBatchCounter += 1;
  const batchId = nextBatchCounter;
  const instances: PrizeInstance[] = [];
  let idx = 0;

  const pushPrize = (x: number, y: number, z: number) => {
    const archetype = PRIZE_ARCHETYPES[(idx * 5 + batchId) % PRIZE_ARCHETYPES.length];
    instances.push({
      ...archetype,
      id: `prize-${batchId}-${idx}`,
      initialPosition: [x, y, z],
      initialRotation: [(idx * 0.41) % Math.PI, (idx * 0.73) % Math.PI, (idx * 0.23) % 0.6],
    });
    idx += 1;
  };

  // Layer 0 (Base): 7 columns x 3 depth lanes = 21 prizes
  const xCols0 = [-1.06, -0.52, 0.02, 0.56, 1.10, 1.64, 2.18];
  const zLanes0 = [-0.48, 0.0, 0.48];
  for (const x of xCols0) {
    for (const z of zLanes0) {
      pushPrize(x, 0.34, z);
    }
  }

  // Layer 1 (Mid-Low): 7 columns x 3 depth lanes = 21 prizes
  const xCols1 = [-0.96, -0.42, 0.12, 0.66, 1.20, 1.74, 2.22];
  const zLanes1 = [-0.44, 0.02, 0.46];
  for (const x of xCols1) {
    for (const z of zLanes1) {
      pushPrize(x, 0.80, z);
    }
  }

  // Layer 2 (Mid-High): 6 columns x 3 depth lanes = 18 prizes
  const xCols2 = [-0.74, -0.18, 0.38, 0.94, 1.50, 2.04];
  const zLanes2 = [-0.40, 0.0, 0.40];
  for (const x of xCols2) {
    for (const z of zLanes2) {
      pushPrize(x, 1.26, z);
    }
  }

  // Layer 3 (Top Crown): 2 prizes resting along the center grabbing corridor = 62 total
  for (const x of [0.15, 1.25]) {
    pushPrize(x, 1.72, 0.0);
  }

  return instances;
}

export function toPrizeSummary(prize: PrizeArchetype & { id: string }): PrizeSummary {
  return {
    id: prize.id,
    kind: prize.kind,
    nameEn: prize.nameEn,
    nameEs: prize.nameEs,
    rarity: prize.rarity,
  };
}
