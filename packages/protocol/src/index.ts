export const PROTOCOL_VERSION = 1;

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 4;

export type ClawAction = 'LEFT' | 'RIGHT' | 'DROP';

export type ClawPhase =
  | 'IDLE'
  | 'LOWERING'
  | 'CLOSING'
  | 'RISING'
  | 'RETURNING'
  | 'RELEASING'
  | 'COOLDOWN';

export type HostClientType = 'web-cabinet' | 'unity';
export type ClientType = HostClientType | 'mobile-controller';

export type PrizeRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface PrizeSummary {
  id: string;
  kind: string;
  nameEn: string;
  nameEs: string;
  rarity: PrizeRarity;
}

export type ErrorCode =
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'INVALID_MESSAGE'
  | 'NOT_AUTHORIZED';

export type ClientToServerMessage =
  | { type: 'CREATE_ROOM'; client: HostClientType }
  | { type: 'JOIN_ROOM'; roomCode: string; role: 'controller' }
  | { type: 'INPUT'; roomCode: string; action: ClawAction; pressed: boolean; seq: number }
  | {
      type: 'GAME_STATE';
      roomCode: string;
      phase: ClawPhase;
      timeLeft: number;
      turnActive: boolean;
      countdown?: number | null;
      wonPrize?: PrizeSummary | null;
    }
  | {
      type: 'END_SESSION';
      roomCode: string;
      wonPrize?: PrizeSummary | null;
    }
  | { type: 'PING'; ts: number };

export type ServerToClientMessage =
  | { type: 'ROOM_CREATED'; roomCode: string; protocolVersion: number }
  | { type: 'ROOM_JOINED'; roomCode: string; role: 'host' | 'controller'; hostClient?: string }
  | { type: 'PEER_STATUS'; roomCode: string; role: 'host' | 'controller'; connected: boolean }
  | { type: 'INPUT'; action: ClawAction; pressed: boolean; seq: number }
  | { type: 'INPUT_RESET'; reason: 'controller_disconnected' | 'room_reset' }
  | {
      type: 'GAME_STATE';
      phase: ClawPhase;
      timeLeft: number;
      turnActive: boolean;
      countdown?: number | null;
      wonPrize?: PrizeSummary | null;
    }
  | {
      type: 'SESSION_ENDED';
      roomCode: string;
      wonPrize?: PrizeSummary | null;
      reason: 'turn_complete';
    }
  | { type: 'ERROR'; code: ErrorCode; message: string }
  | { type: 'PONG'; ts: number };

const VALID_CLAW_ACTIONS = new Set<ClawAction>(['LEFT', 'RIGHT', 'DROP']);
const VALID_CLAW_PHASES = new Set<ClawPhase>([
  'IDLE',
  'LOWERING',
  'CLOSING',
  'RISING',
  'RETURNING',
  'RELEASING',
  'COOLDOWN',
]);
const VALID_HOST_CLIENTS = new Set<HostClientType>(['web-cabinet', 'unity']);
const VALID_RARITIES = new Set<PrizeRarity>(['common', 'rare', 'epic', 'legendary']);
const VALID_ERROR_CODES = new Set<ErrorCode>([
  'ROOM_NOT_FOUND',
  'ROOM_FULL',
  'INVALID_MESSAGE',
  'NOT_AUTHORIZED',
]);

export function normalizeRoomCode(code: string): string {
  return code.trim().toUpperCase();
}

export function isValidRoomCode(code: string): boolean {
  if (typeof code !== 'string') return false;
  const normalized = normalizeRoomCode(code);
  if (normalized.length !== ROOM_CODE_LENGTH) return false;
  for (const ch of normalized) {
    if (!ROOM_CODE_ALPHABET.includes(ch)) return false;
  }
  return true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPrizeSummary(value: unknown): value is PrizeSummary {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.kind === 'string' &&
    typeof value.nameEn === 'string' &&
    typeof value.nameEs === 'string' &&
    typeof value.rarity === 'string' &&
    VALID_RARITIES.has(value.rarity as PrizeRarity)
  );
}

function parseOptionalCountdown(value: unknown): number | null | undefined | 'INVALID' {
  if (value === undefined || value === null) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return 'INVALID';
}

export function parseClientMessage(raw: string): ClientToServerMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(data) || typeof data.type !== 'string') return null;

  switch (data.type) {
    case 'CREATE_ROOM': {
      if (typeof data.client !== 'string' || !VALID_HOST_CLIENTS.has(data.client as HostClientType)) {
        return null;
      }
      return { type: 'CREATE_ROOM', client: data.client as HostClientType };
    }
    case 'JOIN_ROOM': {
      if (
        typeof data.roomCode !== 'string' ||
        !isValidRoomCode(data.roomCode) ||
        data.role !== 'controller'
      ) {
        return null;
      }
      return {
        type: 'JOIN_ROOM',
        roomCode: normalizeRoomCode(data.roomCode),
        role: 'controller',
      };
    }
    case 'INPUT': {
      if (
        typeof data.roomCode !== 'string' ||
        !isValidRoomCode(data.roomCode) ||
        typeof data.action !== 'string' ||
        !VALID_CLAW_ACTIONS.has(data.action as ClawAction) ||
        typeof data.pressed !== 'boolean' ||
        typeof data.seq !== 'number' ||
        !Number.isFinite(data.seq)
      ) {
        return null;
      }
      return {
        type: 'INPUT',
        roomCode: normalizeRoomCode(data.roomCode),
        action: data.action as ClawAction,
        pressed: data.pressed,
        seq: data.seq,
      };
    }
    case 'GAME_STATE': {
      if (
        typeof data.roomCode !== 'string' ||
        !isValidRoomCode(data.roomCode) ||
        typeof data.phase !== 'string' ||
        !VALID_CLAW_PHASES.has(data.phase as ClawPhase) ||
        typeof data.timeLeft !== 'number' ||
        !Number.isFinite(data.timeLeft) ||
        typeof data.turnActive !== 'boolean'
      ) {
        return null;
      }
      const countdown = parseOptionalCountdown(data.countdown);
      if (countdown === 'INVALID') return null;
      const wonPrize =
        data.wonPrize === undefined || data.wonPrize === null
          ? data.wonPrize
          : isPrizeSummary(data.wonPrize)
            ? data.wonPrize
            : 'INVALID';
      if (wonPrize === 'INVALID') return null;
      return {
        type: 'GAME_STATE',
        roomCode: normalizeRoomCode(data.roomCode),
        phase: data.phase as ClawPhase,
        timeLeft: data.timeLeft,
        turnActive: data.turnActive,
        ...(countdown !== undefined ? { countdown } : {}),
        ...(wonPrize !== undefined ? { wonPrize } : {}),
      };
    }
    case 'END_SESSION': {
      if (typeof data.roomCode !== 'string' || !isValidRoomCode(data.roomCode)) {
        return null;
      }
      const wonPrize =
        data.wonPrize === undefined || data.wonPrize === null
          ? data.wonPrize
          : isPrizeSummary(data.wonPrize)
            ? data.wonPrize
            : 'INVALID';
      if (wonPrize === 'INVALID') return null;
      return {
        type: 'END_SESSION',
        roomCode: normalizeRoomCode(data.roomCode),
        ...(wonPrize !== undefined ? { wonPrize } : {}),
      };
    }
    case 'PING': {
      if (typeof data.ts !== 'number' || !Number.isFinite(data.ts)) return null;
      return { type: 'PING', ts: data.ts };
    }
    default:
      return null;
  }
}

export function parseServerMessage(raw: string): ServerToClientMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(data) || typeof data.type !== 'string') return null;

  switch (data.type) {
    case 'ROOM_CREATED': {
      if (
        typeof data.roomCode !== 'string' ||
        !isValidRoomCode(data.roomCode) ||
        typeof data.protocolVersion !== 'number' ||
        !Number.isFinite(data.protocolVersion)
      ) {
        return null;
      }
      return {
        type: 'ROOM_CREATED',
        roomCode: normalizeRoomCode(data.roomCode),
        protocolVersion: data.protocolVersion,
      };
    }
    case 'ROOM_JOINED': {
      if (
        typeof data.roomCode !== 'string' ||
        !isValidRoomCode(data.roomCode) ||
        (data.role !== 'host' && data.role !== 'controller')
      ) {
        return null;
      }
      if (data.hostClient !== undefined && typeof data.hostClient !== 'string') return null;
      return {
        type: 'ROOM_JOINED',
        roomCode: normalizeRoomCode(data.roomCode),
        role: data.role,
        ...(data.hostClient !== undefined ? { hostClient: data.hostClient } : {}),
      };
    }
    case 'PEER_STATUS': {
      if (
        typeof data.roomCode !== 'string' ||
        !isValidRoomCode(data.roomCode) ||
        (data.role !== 'host' && data.role !== 'controller') ||
        typeof data.connected !== 'boolean'
      ) {
        return null;
      }
      return {
        type: 'PEER_STATUS',
        roomCode: normalizeRoomCode(data.roomCode),
        role: data.role,
        connected: data.connected,
      };
    }
    case 'INPUT': {
      if (
        typeof data.action !== 'string' ||
        !VALID_CLAW_ACTIONS.has(data.action as ClawAction) ||
        typeof data.pressed !== 'boolean' ||
        typeof data.seq !== 'number' ||
        !Number.isFinite(data.seq)
      ) {
        return null;
      }
      return {
        type: 'INPUT',
        action: data.action as ClawAction,
        pressed: data.pressed,
        seq: data.seq,
      };
    }
    case 'INPUT_RESET': {
      if (data.reason !== 'controller_disconnected' && data.reason !== 'room_reset') {
        return null;
      }
      return { type: 'INPUT_RESET', reason: data.reason };
    }
    case 'GAME_STATE': {
      if (
        typeof data.phase !== 'string' ||
        !VALID_CLAW_PHASES.has(data.phase as ClawPhase) ||
        typeof data.timeLeft !== 'number' ||
        !Number.isFinite(data.timeLeft) ||
        typeof data.turnActive !== 'boolean'
      ) {
        return null;
      }
      const countdown = parseOptionalCountdown(data.countdown);
      if (countdown === 'INVALID') return null;
      const wonPrize =
        data.wonPrize === undefined || data.wonPrize === null
          ? data.wonPrize
          : isPrizeSummary(data.wonPrize)
            ? data.wonPrize
            : 'INVALID';
      if (wonPrize === 'INVALID') return null;
      return {
        type: 'GAME_STATE',
        phase: data.phase as ClawPhase,
        timeLeft: data.timeLeft,
        turnActive: data.turnActive,
        ...(countdown !== undefined ? { countdown } : {}),
        ...(wonPrize !== undefined ? { wonPrize } : {}),
      };
    }
    case 'SESSION_ENDED': {
      if (
        typeof data.roomCode !== 'string' ||
        !isValidRoomCode(data.roomCode) ||
        data.reason !== 'turn_complete'
      ) {
        return null;
      }
      const wonPrize =
        data.wonPrize === undefined || data.wonPrize === null
          ? data.wonPrize
          : isPrizeSummary(data.wonPrize)
            ? data.wonPrize
            : 'INVALID';
      if (wonPrize === 'INVALID') return null;
      return {
        type: 'SESSION_ENDED',
        roomCode: normalizeRoomCode(data.roomCode),
        reason: 'turn_complete',
        ...(wonPrize !== undefined ? { wonPrize } : {}),
      };
    }
    case 'ERROR': {
      if (
        typeof data.code !== 'string' ||
        !VALID_ERROR_CODES.has(data.code as ErrorCode) ||
        typeof data.message !== 'string'
      ) {
        return null;
      }
      return {
        type: 'ERROR',
        code: data.code as ErrorCode,
        message: data.message,
      };
    }
    case 'PONG': {
      if (typeof data.ts !== 'number' || !Number.isFinite(data.ts)) return null;
      return { type: 'PONG', ts: data.ts };
    }
    default:
      return null;
  }
}
