import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidRoomCode,
  normalizeRoomCode,
  parseClientMessage,
  parseServerMessage,
} from './index.ts';

describe('room code validation', () => {
  it('normalizes whitespace and case', () => {
    assert.equal(normalizeRoomCode(' ab2k '), 'AB2K');
  });

  it('accepts unambiguous 4-character codes and rejects ambiguous/invalid ones', () => {
    assert.equal(isValidRoomCode('AB2K'), true);
    assert.equal(isValidRoomCode(' ab2k '), true);
    assert.equal(isValidRoomCode('AB0K'), false);
    assert.equal(isValidRoomCode('ABOK'), false);
    assert.equal(isValidRoomCode('AB1K'), false);
    assert.equal(isValidRoomCode('ABIK'), false);
    assert.equal(isValidRoomCode('ABC'), false);
    assert.equal(isValidRoomCode('ABCDE'), false);
  });
});

describe('parseClientMessage', () => {
  it('parses valid CREATE_ROOM and JOIN_ROOM messages', () => {
    assert.deepEqual(
      parseClientMessage(JSON.stringify({ type: 'CREATE_ROOM', client: 'web-cabinet' })),
      { type: 'CREATE_ROOM', client: 'web-cabinet' },
    );
    assert.deepEqual(
      parseClientMessage(JSON.stringify({ type: 'JOIN_ROOM', roomCode: ' k9xm ', role: 'controller' })),
      { type: 'JOIN_ROOM', roomCode: 'K9XM', role: 'controller' },
    );
  });

  it('parses valid INPUT, GAME_STATE (with countdown), and END_SESSION messages', () => {
    assert.deepEqual(
      parseClientMessage(
        JSON.stringify({
          type: 'INPUT',
          roomCode: 'k9xm',
          action: 'LEFT',
          pressed: true,
          seq: 42,
        }),
      ),
      { type: 'INPUT', roomCode: 'K9XM', action: 'LEFT', pressed: true, seq: 42 },
    );

    const prize = {
      id: 'p1',
      kind: 'cyber-bear',
      nameEn: 'Plush Bear',
      nameEs: 'Osito Peluche',
      rarity: 'rare',
    };
    assert.deepEqual(
      parseClientMessage(
        JSON.stringify({
          type: 'GAME_STATE',
          roomCode: 'K9XM',
          phase: 'IDLE',
          timeLeft: 18,
          turnActive: true,
          countdown: 3,
          wonPrize: prize,
        }),
      ),
      {
        type: 'GAME_STATE',
        roomCode: 'K9XM',
        phase: 'IDLE',
        timeLeft: 18,
        turnActive: true,
        countdown: 3,
        wonPrize: prize,
      },
    );

    assert.deepEqual(
      parseClientMessage(
        JSON.stringify({
          type: 'END_SESSION',
          roomCode: 'k9xm',
          wonPrize: prize,
        }),
      ),
      {
        type: 'END_SESSION',
        roomCode: 'K9XM',
        wonPrize: prize,
      },
    );
  });

  it('rejects malformed or invalid payloads', () => {
    assert.equal(parseClientMessage('not-json'), null);
    assert.equal(parseClientMessage(JSON.stringify({ type: 'CREATE_ROOM', client: 'unknown' })), null);
    assert.equal(
      parseClientMessage(
        JSON.stringify({ type: 'INPUT', roomCode: '0000', action: 'LEFT', pressed: true, seq: 1 }),
      ),
      null,
    );
    assert.equal(
      parseClientMessage(
        JSON.stringify({
          type: 'GAME_STATE',
          roomCode: 'K9XM',
          phase: 'IDLE',
          timeLeft: 20,
          turnActive: false,
          countdown: 'bad',
        }),
      ),
      null,
    );
  });
});

describe('parseServerMessage', () => {
  it('parses valid server messages including GAME_STATE countdown and SESSION_ENDED', () => {
    assert.deepEqual(
      parseServerMessage(
        JSON.stringify({ type: 'ROOM_CREATED', roomCode: 'k9xm', protocolVersion: 1 }),
      ),
      { type: 'ROOM_CREATED', roomCode: 'K9XM', protocolVersion: 1 },
    );
    assert.deepEqual(
      parseServerMessage(
        JSON.stringify({
          type: 'GAME_STATE',
          phase: 'IDLE',
          timeLeft: 20,
          turnActive: false,
          countdown: 2,
        }),
      ),
      {
        type: 'GAME_STATE',
        phase: 'IDLE',
        timeLeft: 20,
        turnActive: false,
        countdown: 2,
      },
    );
    assert.deepEqual(
      parseServerMessage(JSON.stringify({ type: 'INPUT_RESET', reason: 'controller_disconnected' })),
      { type: 'INPUT_RESET', reason: 'controller_disconnected' },
    );
    assert.deepEqual(
      parseServerMessage(
        JSON.stringify({
          type: 'SESSION_ENDED',
          roomCode: 'K9XM',
          wonPrize: null,
          reason: 'turn_complete',
        }),
      ),
      {
        type: 'SESSION_ENDED',
        roomCode: 'K9XM',
        wonPrize: null,
        reason: 'turn_complete',
      },
    );
    assert.equal(
      parseServerMessage(JSON.stringify({ type: 'ERROR', code: 'BOGUS', message: 'nope' })),
      null,
    );
  });
});
