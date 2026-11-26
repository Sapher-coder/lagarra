# LA GARRA — 3D Claw Machine + QR Smartphone Controller

A portfolio-grade **3D Arcade Claw Machine** built with **Three.js / React Three Fiber + Rapier 3D Physics**, featuring an **instant zero-install smartphone arcade deck paired by QR code over WebSockets**, plus a **decoupled Unity C# SDK**.

Scan the QR code on the arcade machine from your phone's camera and your phone immediately becomes a real-time physical control deck—**red ball-top joystick** (left/right) and **big red DROP button**—with a synchronized **`3 → 2 → 1 → ¡MUEVE!`** countdown and a **20-second turn timer**. When the drop resolves, the room code rotates automatically and presents a fresh QR code for the next player.

---

## Live Demo

![LA GARRA 3D Gameplay](./docs/images/gameplay.gif)

---

## Architecture

```mermaid
flowchart LR
  QR["Phone Camera Scans QR"] --> Pad["Mobile Arcade Deck<br/>(Ball-Top Joystick + Big Red Button)"]
  Pad <-->|"WebSocket JSON (v1)"| Relay["@lagarra/server<br/>(Node.js + ws Room Relay)"]
  Relay <-->|"WebSocket JSON (v1)"| Web3D["@lagarra/web<br/>(Three.js + R3F + Rapier 3D)"]
  Relay <-->|"WebSocket JSON (v1)"| Unity["Unity 3D Scene<br/>(integrations/unity C# SDK)"]
```

## Key Features

- **Pure Skill-Based Rapier 3D Physics (`@lagarra/web`)**: Articulated 3-prong brushed-chrome mechanical claw driven by kinematic Rapier colliders (`setNextKinematicTranslation` / `setNextKinematicRotation`), compound tine scoop geometry, and velocity-capped contact impulses—no magnetic auto-grabbing and no aiming laser.
- **Packed 62-Prize Arcade Pit**: Classic red-and-cream arcade cabinet stocked with 62 dynamic 3D rigid-body prizes filling the playfield up to the acrylic chute divider (`gacha-capsule`, `cyber-bear`, `lucky-star`, `neon-ramen`, `pixel-heart`, `golden-crown`) and a locked front-top camera.
- **Physical Arcade Deck on Your Phone**: Mobile-first `100dvh` controller styled as a brushed-steel arcade panel with an interactive red ball-top joystick (drag/slide or hold `IZQ / DER`), a glossy red `SOLTAR / DROP` button, pointer capture, and vibration haptics.
- **Timed Kiosk Turn & Auto-Rotating QR Sessions**:
  - Pairing via QR immediately triggers a synchronized **`3 → 2 → 1 → ¡MUEVE!`** pre-turn countdown, followed by a **20-second** timer (displayed both on the phone LED strip and in the circular radial ring beside the claw).
  - If time expires, the claw drops automatically.
  - Once the claw completes its cycle, the server emits `SESSION_ENDED` to close the player's phone session, retires the old room code, generates a fresh 4-character room code, and auto-opens the next-session QR modal on the cabinet.
- **Production-Clean UI & Bilingual Support (ES / EN)**: Defaults to Spanish (`es`) with an instant `ES/EN` toggle. Debug helpers (`Turno 20s`, `Rellenar`, room-code/LAN URL fields in the QR modal, and keyboard shortcuts) are stripped automatically via `import.meta.env.DEV`.
- **Decoupled Unity C# SDK (`integrations/unity/`)**: Drop-in `LaGarraClient.cs` (zero external dependencies using `System.Net.WebSockets.ClientWebSocket`) so any Unity 3D scene can reuse the same QR smartphone controller.

## Tech Stack

- **3D & Physics**: Three.js, `@react-three/fiber`, `@react-three/drei`, `@react-three/rapier`
- **Frontend & State**: React 18, TypeScript, Vite 6, Zustand, `qrcode`
- **Realtime Backend**: Node.js 22, `ws`, shared `@lagarra/protocol` package
- **Quality & Verification**: ESLint 9 (`typescript-eslint` + `eslint-plugin-react-hooks`), strict `tsc`, Node test runner (`node --test` + `tsx --test`)
- **External Engine SDK**: Unity C# (`System.Net.WebSockets`)

## Repository Structure

```text
lagarra/
├── apps/
│   ├── server/                 # Node.js WebSocket room relay + LAN IP discovery API
│   └── web/                    # 3D R3F/Rapier Claw Machine + Mobile QR Arcade Deck
├── packages/
│   └── protocol/               # Shared TypeScript v1 message contracts & parsers
├── integrations/
│   └── unity/                  # Standalone Unity C# WebSocket SDK & example receiver
└── docs/
    ├── images/                 # Live 3D gameplay GIF for documentation
    ├── PROTOCOL.md             # Formal WebSocket v1 message & sequence reference
    └── ARCHITECTURE.md         # Claw state machine, Rapier physics & kiosk rotation
```

## Quick Start

```bash
# 1. Install all workspace dependencies
npm install

# 2. Start both the WebSocket relay (:3001) and Vite 3D app (:5173)
npm run dev
```

Open **`http://localhost:5173`** in your desktop browser:
- **On your phone**: Click the connection pill (`Conectado · QR`) and scan the QR code with your phone camera on the same Wi-Fi network (or paste a tunnel URL in dev mode).
- **Single-computer testing (dev mode)**: Open the QR modal and click **Abrir Simulador Móvil**, or use `Turno 20s` / arrow keys + `Space`.

## Scripts

```bash
npm run dev         # Build @lagarra/protocol and run server + web concurrently
npm run build       # Build protocol, server, and production web bundle
npm run lint        # Run ESLint across all TypeScript & React sources
npm run typecheck   # Run TypeScript typechecking across all workspaces
npm test            # Run unit tests for @lagarra/protocol, @lagarra/server & @lagarra/web
npm run check       # Full verification pipeline: lint + typecheck + test + build
```

## Unity Integration

See [integrations/unity/README.md](./integrations/unity/README.md) and [docs/PROTOCOL.md](./docs/PROTOCOL.md) for connecting a Unity 3D claw machine to the exact same WebSocket relay and QR controller.

## Custom Asset Pipeline (Phase 2 Ready)

Prize definitions in `apps/web/src/lib/prizes.ts` expose optional `modelUrl` and `textureUrl` slots backed by `apps/web/public/assets/`, allowing custom `.glb` 3D meshes and 2D textures to drop in cleanly.

## License

Licensed under the **PolyForm Noncommercial License 1.0.0** — see [LICENSE](./LICENSE).  
Personal study, testing, and portfolio evaluation are permitted with attribution (`Required Notice:`); commercial use is prohibited without explicit permission from the author.
