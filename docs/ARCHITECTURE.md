# LA GARRA — Architecture Notes

## System Overview

```mermaid
flowchart LR
  Phone["Smartphone Browser<br/>(/?mode=controller&room=XXXX)"]
  Cabinet["3D Web Cabinet<br/>(Three.js + R3F + Rapier 3D)"]
  Unity["Unity Client<br/>(LaGarraClient.cs)"]
  Proxy["Vite Dev Proxy<br/>(/ws & /api)"]
  Relay["Node.js WebSocket Relay<br/>(@lagarra/server)"]
  Proto["@lagarra/protocol<br/>(TypeScript Types & Parsers)"]

  Phone -->|WebSocket JSON| Proxy
  Cabinet -->|WebSocket JSON| Proxy
  Proxy --> Relay
  Unity -->|Direct WebSocket JSON| Relay
  Proto -.-> Relay
  Proto -.-> Cabinet
  Proto -.-> Phone
```

## Kiosk Turn & Claw State Machines

Turn progression is decoupled from the physical claw cycle:

1. **Turn Stage (`useGameStore.ts`)**:
   - `WAITING` → `COUNTDOWN` (`3 → 2 → 1`) when a phone pairs via QR (`PEER_STATUS`).
   - `COUNTDOWN` → `PLAYING` (`¡MUEVE!`) unlocks the phone joystick/button and ticks the 20-second radial countdown.
   - `PLAYING` → `RESOLVING` when the player presses `SOLTAR` or when the 20s timer hits `0`.
   - `RESOLVING` → `WAITING` after `COOLDOWN` completes, triggering `END_SESSION` so the phone session closes and the server rotates to a fresh 4-character room code for the next player.

2. **Claw Cycle (`ClawAssembly.tsx`)**:

```mermaid
stateDiagram-v2
  [*] --> IDLE
  IDLE --> LOWERING: DROP input or 20s timeout
  LOWERING --> CLOSING: Reached top pile height or floor
  CLOSING --> RISING: Prongs closed smoothly (-0.02 rad)
  RISING --> RETURNING: Top height reached
  RETURNING --> RELEASING: Over prize chute (X = -2.04)
  RELEASING --> COOLDOWN: Prongs opened smoothly (0.54 rad)
  COOLDOWN --> IDLE: Carriage centered & turn completed
```

## Pure Rapier Kinematic Claw Physics

Rather than faking captures with invisible magnets, **LA GARRA** drives real 3D rigid-body interactions at 60 Hz (`timeStep={1/60}`, `maxCcdSubsteps={2}`):

- **Kinematic Claw Colliders**: The central solenoid hub (`CylinderCollider`) and all three curved prongs (each built from 3 compound `CuboidCollider` segments matching the visual `TubeGeometry` silhouette) run as `type="kinematicPosition"` `RigidBody` nodes updated every frame via `setNextKinematicTranslation` and `setNextKinematicRotation`.
- **Smooth Contact Tuning**: Closing stops at `-0.02 rad` so the curved tines form a physical cradle without crushing prizes against infinite-mass kinematic walls; `neon-ramen` uses a smooth `CylinderCollider` to prevent corner wedging; damped sway (`±0.05 rad`) and a per-frame speed cap (`4.2 m/s` linear, `8.0 rad/s` angular) prevent kinematic contact spikes from catapulting prizes.
- **Locked Cabinet Camera & Win Sensor**: `<FixedCamera />` locks the player's viewpoint cleanly onto the front-top arcade angle, and a Rapier `sensor` collider inside the chute detects any prize dropped over the divider.

## Single-Origin Vite Proxy & Production Stripping

In development, Vite (`:5173`) proxies `/api/*` and `/ws` to `@lagarra/server` (`:3001`) and exposes `/api/network-info` so the QR modal auto-resolves the host's LAN IP. Production builds (`import.meta.env.DEV === false`) automatically strip dev-only controls (`Turno 20s`, `Rellenar`, keyboard debug listeners, and room-code/LAN URL fields in the QR modal) so kiosk visitors see only the clean QR prompt.
