using System.Collections;
using UnityEngine;

namespace LaGarra.Integration
{
    /// <summary>
    /// Example Unity component showing how to bind LaGarraClient smartphone inputs
    /// to a 3D claw carriage Transform inside a Unity scene with a 20s turn timer.
    /// </summary>
    public class ExampleClawReceiver : MonoBehaviour
    {
        [SerializeField] private LaGarraClient client;
        [SerializeField] private Transform clawCarriage;
        [SerializeField] private float moveSpeed = 2.0f;
        [SerializeField] private float minX = -1.5f;
        [SerializeField] private float maxX = 1.5f;
        [SerializeField] private float dropDistance = 1.6f;
        [SerializeField] private int turnDurationSeconds = 20;

        private bool _movingLeft;
        private bool _movingRight;
        private bool _isDropping;
        private bool _turnActive;
        private float _timerAccum;
        private int _timeLeft = 20;

        private void OnEnable()
        {
            if (client == null) return;
            client.RoomCreated += HandleRoomCreated;
            client.ControllerConnectionChanged += HandleControllerChanged;
            client.MoveLeftChanged += pressed => _movingLeft = pressed;
            client.MoveRightChanged += pressed => _movingRight = pressed;
            client.DropTriggered += HandleDrop;
        }

        private void OnDisable()
        {
            if (client == null) return;
            client.RoomCreated -= HandleRoomCreated;
            client.ControllerConnectionChanged -= HandleControllerChanged;
            client.DropTriggered -= HandleDrop;
        }

        private void HandleRoomCreated(string roomCode)
        {
            _timeLeft = turnDurationSeconds;
            _turnActive = false;
            client.SendGameState("IDLE", _timeLeft, _turnActive);
        }

        private void HandleControllerChanged(bool connected)
        {
            if (connected)
            {
                _timeLeft = turnDurationSeconds;
                _turnActive = true;
                _timerAccum = 0f;
                client.SendGameState("IDLE", _timeLeft, true);
            }
        }

        private void Update()
        {
            if (_turnActive && !_isDropping)
            {
                _timerAccum += Time.deltaTime;
                if (_timerAccum >= 1f)
                {
                    _timerAccum -= 1f;
                    _timeLeft = Mathf.Max(0, _timeLeft - 1);
                    client.SendGameState("IDLE", _timeLeft, true);
                    if (_timeLeft <= 0)
                    {
                        HandleDrop();
                        return;
                    }
                }
            }

            if (_isDropping || clawCarriage == null) return;

            float dir = (_movingRight ? 1f : 0f) - (_movingLeft ? 1f : 0f);
            if (Mathf.Approximately(dir, 0f)) return;

            Vector3 pos = clawCarriage.position;
            pos.x = Mathf.Clamp(pos.x + dir * moveSpeed * Time.deltaTime, minX, maxX);
            clawCarriage.position = pos;
        }

        private void HandleDrop()
        {
            if (_isDropping || clawCarriage == null) return;
            StartCoroutine(DropRoutine());
        }

        private IEnumerator DropRoutine()
        {
            _isDropping = true;
            client.SendGameState("LOWERING", _timeLeft, _turnActive);

            Vector3 topPos = clawCarriage.position;
            Vector3 bottomPos = topPos + Vector3.down * dropDistance;

            yield return MoveVertical(topPos, bottomPos, 0.9f);
            client.SendGameState("CLOSING", _timeLeft, _turnActive);
            yield return new WaitForSeconds(0.4f);

            client.SendGameState("RISING", _timeLeft, _turnActive);
            yield return MoveVertical(bottomPos, topPos, 0.9f);

            _isDropping = false;
            _turnActive = false;
            client.SendGameState("IDLE", _timeLeft, false);
            client.SendEndSession();
        }

        private IEnumerator MoveVertical(Vector3 from, Vector3 to, float duration)
        {
            float elapsed = 0f;
            while (elapsed < duration)
            {
                elapsed += Time.deltaTime;
                clawCarriage.position = Vector3.Lerp(from, to, elapsed / duration);
                yield return null;
            }
            clawCarriage.position = to;
        }
    }
}
