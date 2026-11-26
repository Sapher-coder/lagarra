using System;
using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.Events;

namespace LaGarra.Integration
{
    /// <summary>
    /// Zero-dependency Unity WebSocket client for LA GARRA.
    /// Connects to the @lagarra/server relay as a "unity" host, receives a 4-character room code,
    /// and dispatches smartphone QR controller inputs on Unity's main thread.
    /// </summary>
    public class LaGarraClient : MonoBehaviour
    {
        [Header("Connection")]
        [Tooltip("WebSocket endpoint of @lagarra/server (e.g., ws://192.168.1.50:3001/ws or wss://your-relay.example.com/ws)")]
        [SerializeField] private string serverWsUrl = "ws://localhost:3001/ws";

        [Tooltip("Base web URL hosting the LA GARRA phone controller UI (used to generate the QR pairing link)")]
        [SerializeField] private string controllerWebBaseUrl = "http://localhost:5173";

        [SerializeField] private bool connectOnStart = true;

        [Header("Unity Events")]
        public UnityEvent<string> onRoomCreated;
        public UnityEvent<bool> onControllerConnectionChanged;
        public UnityEvent<bool> onMoveLeftChanged;
        public UnityEvent<bool> onMoveRightChanged;
        public UnityEvent onDropTriggered;

        public event Action<string> RoomCreated;
        public event Action<bool> ControllerConnectionChanged;
        public event Action<bool> MoveLeftChanged;
        public event Action<bool> MoveRightChanged;
        public event Action DropTriggered;

        public string RoomCode { get; private set; }
        public bool IsConnected => _ws != null && _ws.State == WebSocketState.Open;
        public bool IsControllerConnected { get; private set; }

        public string PairingUrl => string.IsNullOrEmpty(RoomCode)
            ? string.Empty
            : $"{controllerWebBaseUrl.TrimEnd('/')}/?mode=controller&room={RoomCode}";

        private ClientWebSocket _ws;
        private CancellationTokenSource _cts;
        private readonly ConcurrentQueue<string> _incomingQueue = new ConcurrentQueue<string>();

        private async void Start()
        {
            if (connectOnStart)
            {
                await ConnectAsync();
            }
        }

        public async Task ConnectAsync()
        {
            await DisconnectAsync();

            _cts = new CancellationTokenSource();
            _ws = new ClientWebSocket();

            try
            {
                await _ws.ConnectAsync(new Uri(serverWsUrl), _cts.Token);
                _ = ReceiveLoopAsync(_ws, _cts.Token);
                await SendJsonAsync(new CreateRoomMessage());
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[LaGarraClient] Failed to connect to {serverWsUrl}: {ex.Message}");
            }
        }

        public async Task DisconnectAsync()
        {
            if (_cts != null)
            {
                _cts.Cancel();
                _cts.Dispose();
                _cts = null;
            }

            if (_ws != null)
            {
                try
                {
                    if (_ws.State == WebSocketState.Open)
                    {
                        await _ws.CloseAsync(WebSocketCloseStatus.NormalClosure, "Closing", CancellationToken.None);
                    }
                }
                catch
                {
                    // Ignore close exceptions during teardown
                }
                finally
                {
                    _ws.Dispose();
                    _ws = null;
                }
            }
        }

        public async void SendGameState(string phase, int timeLeft, bool turnActive)
        {
            if (string.IsNullOrEmpty(RoomCode) || !IsConnected) return;

            var payload = new GameStateMessage
            {
                roomCode = RoomCode,
                phase = phase,
                timeLeft = timeLeft,
                turnActive = turnActive
            };

            await SendJsonAsync(payload);
        }

        public async void SendEndSession()
        {
            if (string.IsNullOrEmpty(RoomCode) || !IsConnected) return;

            var payload = new EndSessionMessage
            {
                roomCode = RoomCode
            };

            await SendJsonAsync(payload);
        }

        private void Update()
        {
            while (_incomingQueue.TryDequeue(out string rawJson))
            {
                HandleMessageOnMainThread(rawJson);
            }
        }

        private void HandleMessageOnMainThread(string rawJson)
        {
            IncomingServerMessage msg = JsonUtility.FromJson<IncomingServerMessage>(rawJson);
            if (msg == null || string.IsNullOrEmpty(msg.type)) return;

            switch (msg.type)
            {
                case "ROOM_CREATED":
                    RoomCode = msg.roomCode;
                    Debug.Log($"[LaGarraClient] Room created: {RoomCode} | Pair URL: {PairingUrl}");
                    RoomCreated?.Invoke(RoomCode);
                    onRoomCreated?.Invoke(RoomCode);
                    break;

                case "PEER_STATUS":
                    if (msg.role == "controller")
                    {
                        IsControllerConnected = msg.connected;
                        ControllerConnectionChanged?.Invoke(msg.connected);
                        onControllerConnectionChanged?.Invoke(msg.connected);
                    }
                    break;

                case "INPUT":
                    if (msg.action == "LEFT")
                    {
                        MoveLeftChanged?.Invoke(msg.pressed);
                        onMoveLeftChanged?.Invoke(msg.pressed);
                    }
                    else if (msg.action == "RIGHT")
                    {
                        MoveRightChanged?.Invoke(msg.pressed);
                        onMoveRightChanged?.Invoke(msg.pressed);
                    }
                    else if (msg.action == "DROP" && msg.pressed)
                    {
                        DropTriggered?.Invoke();
                        onDropTriggered?.Invoke();
                    }
                    break;

                case "INPUT_RESET":
                    MoveLeftChanged?.Invoke(false);
                    MoveRightChanged?.Invoke(false);
                    onMoveLeftChanged?.Invoke(false);
                    onMoveRightChanged?.Invoke(false);
                    break;

                case "ERROR":
                    Debug.LogWarning($"[LaGarraClient] Server error ({msg.code}): {msg.message}");
                    break;
            }
        }

        private async Task ReceiveLoopAsync(ClientWebSocket socket, CancellationToken token)
        {
            var buffer = new byte[4096];
            var sb = new StringBuilder();

            try
            {
                while (!token.IsCancellationRequested && socket.State == WebSocketState.Open)
                {
                    sb.Clear();
                    WebSocketReceiveResult result;
                    do
                    {
                        result = await socket.ReceiveAsync(new ArraySegment<byte>(buffer), token);
                        if (result.MessageType == WebSocketMessageType.Close)
                        {
                            return;
                        }
                        sb.Append(Encoding.UTF8.GetString(buffer, 0, result.Count));
                    }
                    while (!result.EndOfMessage);

                    _incomingQueue.Enqueue(sb.ToString());
                }
            }
            catch (OperationCanceledException)
            {
                // Expected on shutdown
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[LaGarraClient] Receive loop ended: {ex.Message}");
            }
        }

        private async Task SendJsonAsync<T>(T payload)
        {
            if (_ws == null || _ws.State != WebSocketState.Open) return;
            try
            {
                string json = JsonUtility.ToJson(payload);
                byte[] bytes = Encoding.UTF8.GetBytes(json);
                await _ws.SendAsync(new ArraySegment<byte>(bytes), WebSocketMessageType.Text, true, _cts.Token);
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[LaGarraClient] Send failed: {ex.Message}");
            }
        }

        private async void OnDestroy()
        {
            await DisconnectAsync();
        }
    }
}
