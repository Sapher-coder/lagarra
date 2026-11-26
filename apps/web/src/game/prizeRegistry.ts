import type { RapierRigidBody } from '@react-three/rapier';
import type { PrizeInstance } from '../lib/prizes';

export interface RegisteredPrize {
  body: RapierRigidBody;
  meta: PrizeInstance;
}

export const prizeRegistry = new Map<string, RegisteredPrize>();
