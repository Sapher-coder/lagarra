import crypto from 'node:crypto';
import {
  PROTOCOL_VERSION,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  type ClawPhase,
  type HostClientType,
  type PrizeSummary,
  type ServerToClientMessage,
  parseClientMessage,
} from '@lagarra/protocol';

export interface SocketLike {
  send(data: string): void;
  close?(): void;
  isOpen?: () => boolean;
}

interface CachedGameState {
  phase: ClawPhase;
  timeLeft: number;
  turnActive: boolean;
  countdown?: number | null;
  wonPrize?: PrizeSummary | null;
}

interface Room {
  code: string;
  host: SocketLike;
  hostClient: HostClientType;
  controller: SocketLike | null;
  lastState: CachedGameState | null;
}

type SocketMembership = {
  roomCode: string;
  role: 'host' | 'controller';
};

export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly memberships = new Map<SocketLike, SocketMembership>();

  get roomCount(): number {
    return this.rooms.size;
  }

  private send(socket: SocketLike, message: ServerToClientMessage): void {
    if (socket.isOpen && !socket.isOpen()) return;
    try {
      socket.send(JSON.stringify(message));
    } catch {
      // Ignore broken socket sends; disconnect cleanup handles stale peers.
    }
  }

  private generateRoomCode(excludeCode?: string): string {
    for (let attempt = 0; attempt < 64; attempt += 1) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
        const idx = crypto.randomInt(0, ROOM_CODE_ALPHABET.length);
        code += ROOM_CODE_ALPHABET[idx];
      }
      if (!this.rooms.has(code) && code !== excludeCode) {
        return code;
      }
    }
    throw new Error('Unable to allocate unique room code');
  }

  private isSocketActive(socket: SocketLike | null): boolean {
    if (!socket) return false;
    return socket.isOpen ? socket.isOpen() : true;
  }

  handleRawMessage(socket: SocketLike, raw: string): void {
    const message = parseClientMessage(raw);
    if (!message) {
      this.send(socket, {
        type: 'ERROR',
        code: 'INVALID_MESSAGE',
        message: 'Invalid or unsupported protocol message.',
      });
      return;
    }

    switch (message.type) {
      case 'PING': {
        this.send(socket, { type: 'PONG', ts: message.ts });
        return;
      }

      case 'CREATE_ROOM': {
        this.handleDisconnect(socket);
        const roomCode = this.generateRoomCode();
        const room: Room = {
          code: roomCode,
          host: socket,
          hostClient: message.client,
          controller: null,
          lastState: null,
        };
        this.rooms.set(roomCode, room);
        this.memberships.set(socket, { roomCode, role: 'host' });
        this.send(socket, {
          type: 'ROOM_CREATED',
          roomCode,
          protocolVersion: PROTOCOL_VERSION,
        });
        this.send(socket, {
          type: 'ROOM_JOINED',
          roomCode,
          role: 'host',
          hostClient: message.client,
        });
        return;
      }

      case 'JOIN_ROOM': {
        const room = this.rooms.get(message.roomCode);
        if (!room) {
          this.send(socket, {
            type: 'ERROR',
            code: 'ROOM_NOT_FOUND',
            message: `Room "${message.roomCode}" does not exist.`,
          });
          return;
        }

        const prevMembership = this.memberships.get(socket);
        if (prevMembership && prevMembership.roomCode !== message.roomCode) {
          this.handleDisconnect(socket);
        }

        if (room.controller && room.controller !== socket) {
          if (this.isSocketActive(room.controller)) {
            this.send(room.controller, {
              type: 'ERROR',
              code: 'NOT_AUTHORIZED',
              message: 'Another controller took over this room.',
            });
            room.controller.close?.();
          }
          this.memberships.delete(room.controller);
          this.send(room.host, {
            type: 'INPUT_RESET',
            reason: 'controller_disconnected',
          });
        }

        room.controller = socket;
        this.memberships.set(socket, { roomCode: room.code, role: 'controller' });

        this.send(socket, {
          type: 'ROOM_JOINED',
          roomCode: room.code,
          role: 'controller',
          hostClient: room.hostClient,
        });
        this.send(socket, {
          type: 'PEER_STATUS',
          roomCode: room.code,
          role: 'host',
          connected: true,
        });
        this.send(room.host, {
          type: 'PEER_STATUS',
          roomCode: room.code,
          role: 'controller',
          connected: true,
        });

        if (room.lastState) {
          this.send(socket, {
            type: 'GAME_STATE',
            ...room.lastState,
          });
        }
        return;
      }

      case 'INPUT': {
        const membership = this.memberships.get(socket);
        const room = this.rooms.get(message.roomCode);
        if (!room) {
          this.send(socket, {
            type: 'ERROR',
            code: 'ROOM_NOT_FOUND',
            message: `Room "${message.roomCode}" does not exist.`,
          });
          return;
        }
        if (
          !membership ||
          membership.roomCode !== room.code ||
          membership.role !== 'controller' ||
          room.controller !== socket
        ) {
          this.send(socket, {
            type: 'ERROR',
            code: 'NOT_AUTHORIZED',
            message: 'Only the joined room controller may send INPUT.',
          });
          return;
        }
        this.send(room.host, {
          type: 'INPUT',
          action: message.action,
          pressed: message.pressed,
          seq: message.seq,
        });
        return;
      }

      case 'GAME_STATE': {
        const membership = this.memberships.get(socket);
        const room = this.rooms.get(message.roomCode);
        if (!room) {
          this.send(socket, {
            type: 'ERROR',
            code: 'ROOM_NOT_FOUND',
            message: `Room "${message.roomCode}" does not exist.`,
          });
          return;
        }
        if (
          !membership ||
          membership.roomCode !== room.code ||
          membership.role !== 'host' ||
          room.host !== socket
        ) {
          this.send(socket, {
            type: 'ERROR',
            code: 'NOT_AUTHORIZED',
            message: 'Only the room host may broadcast GAME_STATE.',
          });
          return;
        }

        const cached: CachedGameState = {
          phase: message.phase,
          timeLeft: message.timeLeft,
          turnActive: message.turnActive,
          ...(message.countdown !== undefined ? { countdown: message.countdown } : {}),
          ...(message.wonPrize !== undefined ? { wonPrize: message.wonPrize } : {}),
        };
        room.lastState = cached;

        if (room.controller && this.isSocketActive(room.controller)) {
          this.send(room.controller, {
            type: 'GAME_STATE',
            ...cached,
          });
        }
        return;
      }

      case 'END_SESSION': {
        const membership = this.memberships.get(socket);
        const room = this.rooms.get(message.roomCode);
        if (!room) {
          this.send(socket, {
            type: 'ERROR',
            code: 'ROOM_NOT_FOUND',
            message: `Room "${message.roomCode}" does not exist.`,
          });
          return;
        }
        if (
          !membership ||
          membership.roomCode !== room.code ||
          membership.role !== 'host' ||
          room.host !== socket
        ) {
          this.send(socket, {
            type: 'ERROR',
            code: 'NOT_AUTHORIZED',
            message: 'Only the room host may end the controller session.',
          });
          return;
        }

        if (room.controller) {
          const prevController = room.controller;
          room.controller = null;
          this.memberships.delete(prevController);

          this.send(prevController, {
            type: 'SESSION_ENDED',
            roomCode: room.code,
            reason: 'turn_complete',
            ...(message.wonPrize !== undefined ? { wonPrize: message.wonPrize } : {}),
          });
          prevController.close?.();
        }

        // Rotate room code for the next player's QR session and retire the old room
        const oldCode = room.code;
        const nextCode = this.generateRoomCode(oldCode);
        this.rooms.delete(oldCode);
        const nextRoom: Room = {
          code: nextCode,
          host: room.host,
          hostClient: room.hostClient,
          controller: null,
          lastState: null,
        };
        this.rooms.set(nextCode, nextRoom);
        this.memberships.set(room.host, { roomCode: nextCode, role: 'host' });

        this.send(room.host, {
          type: 'INPUT_RESET',
          reason: 'room_reset',
        });
        this.send(room.host, {
          type: 'PEER_STATUS',
          roomCode: oldCode,
          role: 'controller',
          connected: false,
        });
        this.send(room.host, {
          type: 'ROOM_CREATED',
          roomCode: nextCode,
          protocolVersion: PROTOCOL_VERSION,
        });
      }
    }
  }

  handleDisconnect(socket: SocketLike): void {
    const membership = this.memberships.get(socket);
    if (!membership) return;
    this.memberships.delete(socket);

    const room = this.rooms.get(membership.roomCode);
    if (!room) return;

    if (membership.role === 'controller') {
      if (room.controller === socket) {
        room.controller = null;
        this.send(room.host, {
          type: 'INPUT_RESET',
          reason: 'controller_disconnected',
        });
        this.send(room.host, {
          type: 'PEER_STATUS',
          roomCode: room.code,
          role: 'controller',
          connected: false,
        });
      }
      return;
    }

    if (room.host === socket) {
      if (room.controller) {
        this.memberships.delete(room.controller);
        this.send(room.controller, {
          type: 'PEER_STATUS',
          roomCode: room.code,
          role: 'host',
          connected: false,
        });
      }
      this.rooms.delete(room.code);
    }
  }
}
