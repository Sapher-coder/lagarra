import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialPrizeBatch } from '../lib/prizes';
import { detectInitialLanguage, translations } from '../i18n/translations';
import { TURN_DURATION_SECONDS, useGameStore } from './useGameStore';

describe('createInitialPrizeBatch', () => {
  it('spawns 62 unique prizes safely inside the playfield pit', () => {
    const batch = createInitialPrizeBatch();
    assert.equal(batch.length, 62);

    const ids = new Set(batch.map((p) => p.id));
    assert.equal(ids.size, 62);

    for (const prize of batch) {
      const [x, y, z] = prize.initialPosition;
      assert.ok(x > -1.35 && x < 2.45, `Prize x=${x} out of playfield bounds`);
      assert.ok(y > 0.2 && y < 2.0, `Prize y=${y} out of bounds`);
      assert.ok(Math.abs(z) < 0.75, `Prize z=${z} out of playfield depth`);
    }
  });
});

describe('i18n translations', () => {
  it('defaults to Spanish and keeps ES/EN dictionaries aligned', () => {
    assert.equal(detectInitialLanguage(), 'es');
    assert.deepEqual(Object.keys(translations.es).sort(), Object.keys(translations.en).sort());
    assert.deepEqual(
      Object.keys(translations.es.phases).sort(),
      Object.keys(translations.en.phases).sort(),
    );
    assert.deepEqual(
      Object.keys(translations.es.rarities).sort(),
      Object.keys(translations.en.rarities).sort(),
    );
  });
});

describe('useGameStore turn lifecycle', () => {
  beforeEach(() => {
    useGameStore.setState({
      lang: 'es',
      phase: 'IDLE',
      turnStage: 'WAITING',
      countdown: null,
      turnActive: false,
      timeLeft: TURN_DURATION_SECONDS,
      prizes: createInitialPrizeBatch(),
      turnWonPrize: null,
      lastWonPrize: null,
      turnResult: null,
      dropNonce: 0,
      endSessionNonce: 0,
      activeInputs: { left: false, right: false },
    });
  });

  it('runs 3-2-1 countdown -> PLAYING -> 20s timer -> auto-drop -> completeTurn', () => {
    const store = useGameStore.getState();

    // Cannot drop while still WAITING
    assert.equal(store.triggerDrop(), false);

    store.startTurn();
    assert.equal(useGameStore.getState().turnStage, 'COUNTDOWN');
    assert.equal(useGameStore.getState().countdown, 3);
    assert.equal(useGameStore.getState().turnActive, false);

    // Cannot drop during COUNTDOWN
    assert.equal(useGameStore.getState().triggerDrop(), false);

    useGameStore.getState().tickCountdown();
    assert.equal(useGameStore.getState().countdown, 2);

    useGameStore.getState().tickCountdown();
    assert.equal(useGameStore.getState().countdown, 1);

    useGameStore.getState().tickCountdown();
    assert.equal(useGameStore.getState().countdown, null);
    assert.equal(useGameStore.getState().turnStage, 'PLAYING');
    assert.equal(useGameStore.getState().turnActive, true);
    assert.equal(useGameStore.getState().timeLeft, TURN_DURATION_SECONDS);

    // Tick down 20 seconds -> triggers auto-drop at 0
    for (let i = 0; i < TURN_DURATION_SECONDS - 1; i += 1) {
      useGameStore.getState().tickTimer();
      assert.equal(useGameStore.getState().turnStage, 'PLAYING');
    }
    assert.equal(useGameStore.getState().timeLeft, 1);

    useGameStore.getState().tickTimer();
    assert.equal(useGameStore.getState().timeLeft, 0);
    assert.equal(useGameStore.getState().turnStage, 'RESOLVING');
    assert.equal(useGameStore.getState().turnActive, false);
    assert.equal(useGameStore.getState().dropNonce, 1);

    // Record a prize win and finish the turn
    const targetId = useGameStore.getState().prizes[0].id;
    const won = useGameStore.getState().recordPrizeWin(targetId);
    assert.ok(won && won.id === targetId);
    assert.equal(useGameStore.getState().prizes.length, 61);

    useGameStore.getState().completeTurn();
    const ended = useGameStore.getState();
    assert.equal(ended.turnStage, 'WAITING');
    assert.equal(ended.timeLeft, TURN_DURATION_SECONDS);
    assert.equal(ended.endSessionNonce, 1);
    assert.equal(ended.turnResult?.finished, true);
    assert.equal(ended.turnResult?.wonPrize?.id, targetId);
  });
});
