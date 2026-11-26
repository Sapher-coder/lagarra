using System;

namespace LaGarra.Integration
{
    public static class LaGarraProtocolConstants
    {
        public const int ProtocolVersion = 1;
    }

    [Serializable]
    public class CreateRoomMessage
    {
        public string type = "CREATE_ROOM";
        public string client = "unity";
    }

    [Serializable]
    public class GameStateMessage
    {
        public string type = "GAME_STATE";
        public string roomCode;
        public string phase;
        public int timeLeft;
        public bool turnActive;
        public int countdown;
    }

    [Serializable]
    public class EndSessionMessage
    {
        public string type = "END_SESSION";
        public string roomCode;
    }

    [Serializable]
    public class PingMessage
    {
        public string type = "PING";
        public long ts;
    }

    [Serializable]
    public class IncomingServerMessage
    {
        public string type;
        public string roomCode;
        public int protocolVersion;
        public string role;
        public bool connected;
        public string action;
        public bool pressed;
        public int seq;
        public string reason;
        public string code;
        public string message;
        public long ts;
    }
}
