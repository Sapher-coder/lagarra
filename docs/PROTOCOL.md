# LA GARRA — WebSocket Protocol Specification (`v1`)

Transport: WebSocket (`/ws`) carrying UTF-8 JSON text frames.

## Timed Turn & Session Rotation Lifecycle

```mermaid
sequenceDiagram
  autonumber
  participant Host as Arcade Host (Web 3D or Unity)
  participant Relay as WebSocket Relay (@lagarra/server)
  participant Phone as Mobile QR Controller

  Host->>Relay: {"type":"CREATE_ROOM","client":"web-cabinet"}
  Relay-->>Host: {"type":"ROOM_CREATED","roomCode":"K9XM","protocolVersion":1}

  Phone->>Relay: {"type":"JOIN_ROOM","roomCode":"K9XM","role":"controller"}
  Relay-->>Phone: {"type":"ROOM_JOINED","roomCode":"K9XM","role":"controller","hostClient":"web-cabinet"}
  Relay-->>Host: {"type":"PEER_STATUS","roomCode":"K9XM","role":"controller","connected":true}

  Host->>Relay: {"type":"GAME_STATE","roomCode":"K9XM","phase":"IDLE","timeLeft":20,"turnActive":false,"countdown":3}
  Relay-->>Phone: {"type":"GAME_STATE","phase":"IDLE","timeLeft":20,"turnActive":false,"countdown":3}

  Phone->>Relay: {"type":"INPUT","roomCode":"K9XM","action":"RIGHT","pressed":true,"seq":1}
  Relay-->>Host: {"type":"INPUT","action":"RIGHT","pressed":true,"seq":1}
  Phone->>Relay: {"type":"INPUT","roomCode":"K9XM","action":"DROP","pressed":true,"seq":2}
  Relay-->>Host: {"type":"INPUT","action":"DROP","pressed":true,"seq":2}

  Note over Host: Claw drops, grabs, returns to chute & resolves win
  Host->>Relay: {"type":"END_SESSION","roomCode":"K9XM","wonPrize":{...}}
  Relay-->>Phone: {"type":"SESSION_ENDED","roomCode":"K9XM","wonPrize":{...},"reason":"turn_complete"}
  Relay-->>Host: {"type":"PEER_STATUS","roomCode":"K9XM","role":"controller","connected":false}
  Relay-->>Host: {"type":"ROOM_CREATED","roomCode":"P4NT","protocolVersion":1}
```

## Room Codes

- 4 uppercase characters from the unambiguous alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (omits `0`, `O`, `1`, `I`).

## Client → Server Messages

| `type` | Fields | Sent By | Description |
| --- | --- | --- | --- |
| `CREATE_ROOM` | `client: "web-cabinet" \| "unity"` | Host | Creates a room and binds the socket as host. |
| `JOIN_ROOM` | `roomCode: string`, `role: "controller"` | Phone | Joins an existing room as its active controller. |
| `INPUT` | `roomCode: string`, `action: "LEFT" \| "RIGHT" \| "DROP"`, `pressed: boolean`, `seq: number` | Phone | Relays joystick/button press & release events to the host. |
| `GAME_STATE` | `roomCode: string`, `phase: ClawPhase`, `timeLeft: number`, `turnActive: boolean`, `countdown?: number \| null`, `wonPrize?: PrizeSummary \| null` | Host | Publishes authoritative timer, 3-2-1 countdown & machine state to the controller. |
| `END_SESSION` | `roomCode: string`, `wonPrize?: PrizeSummary \| null` | Host | Ends the current turn, emits `SESSION_ENDED`, retires the old code, and assigns a fresh room code for the next QR session. |
| `PING` | `ts: number` | Any | Application-level heartbeat. |

## Server → Client Messages

| `type` | Fields | Sent To | Description |
| --- | --- | --- | --- |
| `ROOM_CREATED` | `roomCode: string`, `protocolVersion: number` | Host | Confirms room creation or rotation (`protocolVersion: 1`). |
| `ROOM_JOINED` | `roomCode: string`, `role: "host" \| "controller"`, `hostClient?: string` | Caller | Confirms room membership. |
| `PEER_STATUS` | `roomCode: string`, `role: "host" \| "controller"`, `connected: boolean` | Peer | Notifies connection/disconnection of the opposite peer. |
| `INPUT` | `action: "LEFT" \| "RIGHT" \| "DROP"`, `pressed: boolean`, `seq: number` | Host | Forwarded input event from the controller. |
| `INPUT_RESET` | `reason: "controller_disconnected" \| "room_reset"` | Host | Safety signal so held movement buttons never stay stuck. |
| `GAME_STATE` | `phase`, `timeLeft`, `turnActive`, `countdown?`, `wonPrize?` | Controller | Latest authoritative arcade state & countdown timer. |
| `SESSION_ENDED` | `roomCode`, `wonPrize?`, `reason: "turn_complete"` | Controller | Notifies the phone that the turn finished and the session is closed. |
| `ERROR` | `code: "ROOM_NOT_FOUND" \| "ROOM_FULL" \| "INVALID_MESSAGE" \| "NOT_AUTHORIZED"`, `message: string` | Caller | Protocol or validation error. |
| `PONG` | `ts: number` | Caller | Heartbeat response. |
