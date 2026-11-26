# Unity Integration SDK (`LA GARRA`)

Because **LA GARRA** decouples the smartphone QR controller from the game engine via a lightweight JSON-over-WebSocket protocol (`v1`), **any Unity 3D or 2D scene** can act as the arcade host without duplicating the web controller or relay server.

## Requirements

- **Unity 2022.3 LTS** or **Unity 6** (with `.NET Standard 2.1` or `.NET Framework` scripting backend — `System.Net.WebSockets.ClientWebSocket` is built in, zero NuGet/Asset Store packages required).
- Running instance of `@lagarra/server` (local or deployed) and `@lagarra/web` (serving the mobile controller UI).

## Setup Steps

1. Copy the `integrations/unity/Scripts/` folder into your Unity project under `Assets/LaGarra/Scripts/`.
2. Create an empty GameObject (e.g., `LaGarraNetwork`) and attach **`LaGarraClient`**.
3. Configure in the Inspector:
   - **Server Ws Url**: `ws://<YOUR_LAN_IP>:3001/ws` (or `wss://...` in production).
   - **Controller Web Base Url**: `http://<YOUR_LAN_IP>:5173` (or your deployed web URL).
4. Attach **`ExampleClawReceiver`** (or bind your own script to `LaGarraClient.onMoveLeftChanged`, `onMoveRightChanged`, and `onDropTriggered`).
5. Press **Play** in Unity:
   - Check the Console for: `[LaGarraClient] Room created: XXXX | Pair URL: ...`.
   - Open the printed **Pair URL** on your phone (or encode `client.PairingUrl` into a QR code inside your Unity UI).
   - Move the ball-top joystick **LEFT / RIGHT** and tap the red **DROP** button on your phone to drive the Unity claw during the 20s turn; when `SendEndSession()` fires, the relay closes the phone session and rotates to a fresh room code (`ROOM_CREATED`) for the next player.

## Architecture Note

`LaGarraClient` reads WebSocket frames on a background task, enqueues raw JSON into a thread-safe `ConcurrentQueue<string>`, and dispatches events on Unity's main thread inside `Update()`. If the phone disconnects mid-hold, the server emits `INPUT_RESET`, automatically releasing `_movingLeft` and `_movingRight` so your claw never gets stuck.
