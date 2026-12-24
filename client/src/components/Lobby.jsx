import { useRoom } from "../context/RoomContext";
import { socket } from "../socket/socket";
import PlayerList from "./PlayerList";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

const Lobby = () => {
  const { room, players, spectators, isHost, myId } = useRoom();
  const navigate = useNavigate();

  const handleStart = () => {
    socket.emit("startSession");
  };

  useEffect(() => {
    const onSessionStarting = () => navigate("/gamemultiplayer");
    socket.on("sessionStarting", onSessionStarting);
    return () => socket.off("sessionStarting", onSessionStarting);
  }, [navigate]);

  const backButton = (
    <button
      onClick={() => navigate("/")}
      className="-ml-2 flex min-h-11 items-center self-start rounded-lg px-2 text-sm text-haze transition hover:text-paper"
    >
      ← Back
    </button>
  );

  if (!room) {
    return (
      <div className="screen dotted flex flex-col">
        {backButton}
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-haze">
          <div className="h-7 w-7 animate-spin rounded-full border-[3px] border-line border-t-hot" />
          <p className="text-sm">Connecting to room...</p>
        </div>
      </div>
    );
  }

  const inGame = room.status === "active";
  const isPlayer = players.some((p) => p.discordId === myId);
  const canStart = isHost && players.length >= 2 && room.status === "lobby";
  const spotsLeft = room.capacity - players.length;

  return (
    <div className="screen dotted flex items-center justify-center">
      <div className="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-line bg-panel p-4 sm:p-6 md:max-w-lg short:max-w-4xl">
        <header>
          {backButton}
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-2xl font-bold text-paper">Room Lobby</h1>
            <span className="shrink-0 rounded-full border border-line bg-raised px-3 py-1 text-xs font-medium text-haze">
              {inGame ? "Game in progress" : "Waiting"}
            </span>
          </div>
        </header>

        <div className="flex flex-col gap-4 short:grid short:grid-cols-2 short:items-start">
          <section className="rounded-xl border border-line bg-raised p-3 sm:p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-medium text-haze">Players</h2>
              <span className="text-sm font-semibold tabular-nums text-paper">
                {players.length}
                <span className="font-medium text-haze"> / {room.capacity}</span>
              </span>
            </div>

            <PlayerList members={players} myId={myId} />

            {spotsLeft > 0 && (
              <p className="mt-3 text-xs text-haze">
                {spotsLeft} spot{spotsLeft !== 1 ? "s" : ""} remaining
              </p>
            )}
          </section>

          <div className="flex flex-col gap-4">
            {spectators.length > 0 && (
              <section className="rounded-xl border border-line bg-raised p-3 sm:p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-medium text-haze">Spectators</h2>
                  <span className="text-sm font-semibold tabular-nums text-paper">
                    {spectators.length}
                  </span>
                </div>
                <PlayerList members={spectators} myId={myId} />
              </section>
            )}

            <footer>
              {inGame ? (
                <button
                  onClick={() => navigate("/gamemultiplayer")}
                  className="min-h-12 w-full rounded-lg bg-hot px-5 font-semibold text-white transition active:scale-[0.98]"
                >
                  {isPlayer ? "Return to game" : "Watch game"}
                </button>
              ) : isHost ? (
                <button
                  onClick={handleStart}
                  disabled={!canStart}
                  className="min-h-12 w-full rounded-lg bg-hot px-5 font-semibold text-white transition active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-raised disabled:text-haze disabled:active:scale-100"
                >
                  {players.length < 2 ? "Waiting for players..." : "Start game"}
                </button>
              ) : (
                <p className="py-3 text-center text-sm text-haze">
                  Waiting for the host to start the game...
                </p>
              )}
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Lobby;
