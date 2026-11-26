import { create } from 'zustand';
import type { ClawPhase, PrizeSummary } from '@lagarra/protocol';
import type { WsConnectionStatus } from '../lib/wsClient';
import { arcadeAudio } from '../lib/audio';
import { createInitialPrizeBatch, toPrizeSummary, type PrizeInstance } from '../lib/prizes';
import { detectInitialLanguage, type Language } from '../i18n/translations';

export const TURN_DURATION_SECONDS = 20;

export type TurnStage = 'WAITING' | 'COUNTDOWN' | 'PLAYING' | 'RESOLVING';

export interface ActiveInputs {
  left: boolean;
  right: boolean;
}

export interface TurnResult {
  finished: boolean;
  wonPrize: PrizeSummary | null;
}

interface GameStoreState {
  lang: Language;
  soundEnabled: boolean;
  roomCode: string | null;
  wsStatus: WsConnectionStatus;
  controllerConnected: boolean;
  phase: ClawPhase;
  turnStage: TurnStage;
  countdown: number | null;
  turnActive: boolean;
  timeLeft: number;
  turnNumber: number;
  prizes: PrizeInstance[];
  turnWonPrize: PrizeSummary | null;
  lastWonPrize: PrizeSummary | null;
  turnResult: TurnResult | null;
  winBurstNonce: number;
  dropNonce: number;
  endSessionNonce: number;
  activeInputs: ActiveInputs;
  clawX: number;

  setLang: (lang: Language) => void;
  toggleLang: () => void;
  toggleSound: () => void;
  setRoomCode: (code: string | null) => void;
  setWsStatus: (status: WsConnectionStatus) => void;
  setControllerConnected: (connected: boolean) => void;
  setPhase: (phase: ClawPhase) => void;
  setClawX: (x: number) => void;
  setInput: (direction: 'left' | 'right', pressed: boolean) => void;
  resetInputs: () => void;
  startTurn: () => void;
  tickCountdown: () => void;
  tickTimer: () => void;
  triggerDrop: () => boolean;
  completeTurn: () => void;
  refillPrizes: () => void;
  recordPrizeWin: (prizeId: string) => PrizeSummary | null;
  clearLastWonPrize: () => void;
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  lang: detectInitialLanguage(),
  soundEnabled: true,
  roomCode: null,
  wsStatus: 'connecting',
  controllerConnected: false,
  phase: 'IDLE',
  turnStage: 'WAITING',
  countdown: null,
  turnActive: false,
  timeLeft: TURN_DURATION_SECONDS,
  turnNumber: 0,
  prizes: createInitialPrizeBatch(),
  turnWonPrize: null,
  lastWonPrize: null,
  turnResult: null,
  winBurstNonce: 0,
  dropNonce: 0,
  endSessionNonce: 0,
  activeInputs: { left: false, right: false },
  clawX: 0.25,

  setLang: (lang) => set({ lang }),
  toggleLang: () => set((s) => ({ lang: s.lang === 'en' ? 'es' : 'en' })),
  toggleSound: () =>
    set((s) => {
      const next = !s.soundEnabled;
      arcadeAudio.setEnabled(next);
      return { soundEnabled: next };
    }),
  setRoomCode: (roomCode) => set({ roomCode }),
  setWsStatus: (wsStatus) => set({ wsStatus }),
  setControllerConnected: (controllerConnected) => set({ controllerConnected }),
  setPhase: (phase) => set({ phase }),
  setClawX: (clawX) => set({ clawX }),

  setInput: (direction, pressed) =>
    set((s) => ({
      activeInputs: {
        ...s.activeInputs,
        [direction]: pressed,
      },
    })),

  resetInputs: () => set({ activeInputs: { left: false, right: false } }),

  startTurn: () => {
    const state = get();
    if (state.phase !== 'IDLE') return;
    arcadeAudio.playCountdownStep(3);
    set((s) => ({
      turnStage: 'COUNTDOWN',
      countdown: 3,
      turnActive: false,
      timeLeft: TURN_DURATION_SECONDS,
      turnNumber: s.turnNumber + 1,
      turnWonPrize: null,
      lastWonPrize: null,
      turnResult: null,
      activeInputs: { left: false, right: false },
    }));
  },

  tickCountdown: () => {
    const state = get();
    if (state.turnStage !== 'COUNTDOWN' || state.countdown === null) return;

    if (state.countdown > 1) {
      const next = state.countdown - 1;
      arcadeAudio.playCountdownStep(next);
      set({ countdown: next });
      return;
    }

    arcadeAudio.playGoChime();
    set({
      countdown: null,
      turnStage: 'PLAYING',
      turnActive: true,
      timeLeft: TURN_DURATION_SECONDS,
    });
  },

  tickTimer: () => {
    const state = get();
    if (state.turnStage !== 'PLAYING' || state.phase !== 'IDLE') return;

    const next = Math.max(0, state.timeLeft - 1);
    set({ timeLeft: next });

    if (next > 0 && next <= 5) {
      arcadeAudio.playCountdownBeep(next <= 3);
    }

    if (next === 0) {
      get().triggerDrop();
    }
  },

  triggerDrop: () => {
    const state = get();
    if (state.phase !== 'IDLE' || state.turnStage !== 'PLAYING') {
      return false;
    }
    arcadeAudio.playDropStart();
    set((s) => ({
      turnStage: 'RESOLVING',
      turnActive: false,
      dropNonce: s.dropNonce + 1,
      lastWonPrize: null,
      turnResult: null,
      activeInputs: { left: false, right: false },
    }));
    return true;
  },

  completeTurn: () => {
    const state = get();
    set((s) => ({
      turnStage: 'WAITING',
      turnActive: false,
      countdown: null,
      timeLeft: TURN_DURATION_SECONDS,
      activeInputs: { left: false, right: false },
      turnResult: {
        finished: true,
        wonPrize: state.turnWonPrize,
      },
      endSessionNonce: s.endSessionNonce + 1,
    }));
  },

  refillPrizes: () => {
    arcadeAudio.playTurnStart();
    set({ prizes: createInitialPrizeBatch(), lastWonPrize: null });
  },

  recordPrizeWin: (prizeId) => {
    const state = get();
    const target = state.prizes.find((p) => p.id === prizeId);
    if (!target) return null;

    const summary = toPrizeSummary(target);
    arcadeAudio.playWin();

    set((s) => ({
      prizes: s.prizes.filter((p) => p.id !== prizeId),
      turnWonPrize: summary,
      lastWonPrize: summary,
      winBurstNonce: s.winBurstNonce + 1,
    }));

    return summary;
  },

  clearLastWonPrize: () => set({ lastWonPrize: null }),
}));
