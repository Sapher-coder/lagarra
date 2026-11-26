import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ServerToClientMessage } from '@lagarra/protocol';
import { RoomManager, type SocketLike } from './roomManager.js';

class MockSocket implements SocketLike {
  public readonly sent: ServerToClientMessage[] = [];
  public closed = false;

  send(data: string): void {
    this.sent.push(JSON.parse(data) as ServerToClientMessage);
  }

  close(): void {
    this.closed = true;
  }

  isOpen = (): boolean => !this.closed;

  last(): ServerToClientMessage | undefined {
    return this.sent[this.sent.length - 1];
  }
}

describe('RoomManager', () => {
  it('creates a room, pairs a controller, caches state, and relays inputs', () => {
    const manager = new RoomManager();
    const host = new MockSocket();
    const controller = new MockSocket();

    manager.handleRawMessage(host, JSON.stringify({ type: 'CREATE_ROOM', client: 'web-cabinet' }));
    assert.equal(manager.roomCount, 1);

    const created = host.sent.find((m) => m.type === 'ROOM_CREATED');
    assert.ok(created && created.type === 'ROOM_CREATED');
    const roomCode = created.roomCode;

    manager.handleRawMessage(
      host,
      JSON.stringify({
        type: 'GAME_STATE',
        roomCode,
        phase: 'IDLE',
        timeLeft: 20,
        turnActive: true,
        countdown: null,
      }),
    );

    manager.handleRawMessage(
      controller,
      JSON.stringify({ type: 'JOIN_ROOM', roomCode, role: 'controller' }),
    );

    assert.ok(
      controller.sent.some((m) => m.type === 'ROOM_JOINED' && m.role === 'controller'),
    );
    assert.ok(
      controller.sent.some((m) => m.type === 'PEER_STATUS' && m.role === 'host' && m.connected),
    );
    assert.ok(
      controller.sent.some(
        (m) =>
          m.type === 'GAME_STATE' &&
          m.phase === 'IDLE' &&
          m.timeLeft === 20 &&
          m.turnActive === true,
      ),
    );
    assert.ok(
      host.sent.some(
        (m) => m.type === 'PEER_STATUS' && m.role === 'controller' && m.connected === true,
      ),
    );

    manager.handleRawMessage(
      controller,
      JSON.stringify({ type: 'INPUT', roomCode, action: 'RIGHT', pressed: true, seq: 1 }),
    );
    assert.deepEqual(host.last(), { type: 'INPUT', action: 'RIGHT', pressed: true, seq: 1 });
  });

  it('ends controller session and rotates to a fresh room code when host sends END_SESSION', () => {
    const manager = new RoomManager();
    const host = new MockSocket();
    const controller = new MockSocket();

    manager.handleRawMessage(host, JSON.stringify({ type: 'CREATE_ROOM', client: 'web-cabinet' }));
    const created = host.sent.find((m) => m.type === 'ROOM_CREATED');
    assert.ok(created && created.type === 'ROOM_CREATED');
    const firstCode = created.roomCode;

    manager.handleRawMessage(
      controller,
      JSON.stringify({ type: 'JOIN_ROOM', roomCode: firstCode, role: 'controller' }),
    );

    manager.handleRawMessage(
      host,
      JSON.stringify({
        type: 'END_SESSION',
        roomCode: firstCode,
        wonPrize: null,
      }),
    );

    assert.deepEqual(controller.last(), {
      type: 'SESSION_ENDED',
      roomCode: firstCode,
      wonPrize: null,
      reason: 'turn_complete',
    });
    assert.equal(controller.closed, true);
    assert.ok(host.sent.some((m) => m.type === 'INPUT_RESET' && m.reason === 'room_reset'));
    assert.ok(
      host.sent.some(
        (m) => m.type === 'PEER_STATUS' && m.role === 'controller' && m.connected === false,
      ),
    );

    const rotated = host.last();
    assert.ok(rotated && rotated.type === 'ROOM_CREATED');
    assert.notEqual(rotated.roomCode, firstCode);
    assert.equal(manager.roomCount, 1);

    // Old room code is retired
    const lateController = new MockSocket();
    manager.handleRawMessage(
      lateController,
      JSON.stringify({ type: 'JOIN_ROOM', roomCode: firstCode, role: 'controller' }),
    );
    assert.equal(lateController.last()?.type, 'ERROR');
    assert.equal((lateController.last() as { code: string }).code, 'ROOM_NOT_FOUND');
  });

  it('sends INPUT_RESET and PEER_STATUS when controller disconnects', () => {
    const manager = new RoomManager();
    const host = new MockSocket();
    const controller = new MockSocket();

    manager.handleRawMessage(host, JSON.stringify({ type: 'CREATE_ROOM', client: 'unity' }));
    const created = host.sent.find((m) => m.type === 'ROOM_CREATED');
    assert.ok(created && created.type === 'ROOM_CREATED');

    manager.handleRawMessage(
      controller,
      JSON.stringify({ type: 'JOIN_ROOM', roomCode: created.roomCode, role: 'controller' }),
    );

    manager.handleDisconnect(controller);

    assert.ok(
      host.sent.some(
        (m) => m.type === 'INPUT_RESET' && m.reason === 'controller_disconnected',
      ),
    );
    assert.ok(
      host.sent.some(
        (m) => m.type === 'PEER_STATUS' && m.role === 'controller' && m.connected === false,
      ),
    );
    assert.equal(manager.roomCount, 1);
  });

  it('deletes room and notifies controller when host disconnects', () => {
    const manager = new RoomManager();
    const host = new MockSocket();
    const controller = new MockSocket();

    manager.handleRawMessage(host, JSON.stringify({ type: 'CREATE_ROOM', client: 'web-cabinet' }));
    const created = host.sent.find((m) => m.type === 'ROOM_CREATED');
    assert.ok(created && created.type === 'ROOM_CREATED');

    manager.handleRawMessage(
      controller,
      JSON.stringify({ type: 'JOIN_ROOM', roomCode: created.roomCode, role: 'controller' }),
    );

    manager.handleDisconnect(host);
    assert.equal(manager.roomCount, 0);
    assert.deepEqual(controller.last(), {
      type: 'PEER_STATUS',
      roomCode: created.roomCode,
      role: 'host',
      connected: false,
    });
  });

  it('returns ROOM_NOT_FOUND when joining a nonexistent room', () => {
    const manager = new RoomManager();
    const controller = new MockSocket();

    manager.handleRawMessage(
      controller,
      JSON.stringify({ type: 'JOIN_ROOM', roomCode: 'ZZZZ', role: 'controller' }),
    );

    assert.equal(controller.last()?.type, 'ERROR');
    assert.equal((controller.last() as { code: string }).code, 'ROOM_NOT_FOUND');
  });
});
