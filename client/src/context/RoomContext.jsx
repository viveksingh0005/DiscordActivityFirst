import { createContext, useContext, useEffect, useState } from "react";
import { socket, connectSocket, disconnectSocket } from "../socket/socket";

const RoomContext = createContext(null);

const NEW_GAME = {
  phase: "waiting", // "waiting" | "showing" | "guessing" | "result" | "ended"
  roundNumber: 0,
  pattern: [],
  phaseEndsAt: null,
  scores: [],
  leaderboard: [],
};

export const RoomProvider = ({ children, instanceId, discordUser }) => {
  const [room, setRoom] = useState(null);
  const [players, setPlayers] = useState([]);
  const [spectators, setSpectators] = useState([]);
  const [isHost, setIsHost] = useState(false);
  const [session, setSession] = useState(null);
  // Kept here rather than in PatternGame: the first round starts before that
  // screen is open, and players can leave the screen and come back
  const [game, setGame] = useState(NEW_GAME);

  useEffect(() => {
    if (!instanceId || !discordUser) {
      console.log("[RoomProvider] waiting for Discord data:", { instanceId, discordUser });
      return;
    }

    console.log("[RoomProvider] connecting with:", { instanceId, discordUser });
    connectSocket({ instanceId, discordUser });

    const onConnect = () => console.log("[socket] connected:", socket.id);
    const onConnectError = (err) => console.log("[socket] connect_error:", err.message);
    const onRoomUpdate = (data) => {
      console.log("[socket] roomUpdate received:", data);
      setRoom(data.room);
      setPlayers(data.players);
      setSpectators(data.spectators);
      const me = data.players.find((p) => p.discordId === socket.auth?.discordId);
      setIsHost(!!me?.isHost);
    };
    const onSessionUpdate = (data) => {
      console.log("[socket] sessionUpdate received:", data);
      setSession(data);
    };
    const onSessionStarting = () => setGame(NEW_GAME);
    const onShowPattern = (data) =>
      setGame({
        ...NEW_GAME,
        phase: "showing",
        roundNumber: data.roundNumber,
        pattern: data.pattern,
        phaseEndsAt: data.phaseEndsAt,
      });
    const onHidePattern = (data) =>
      setGame((prev) =>
        // Someone who joined mid-round has no round to guess yet
        prev.phase === "showing"
          ? { ...prev, phase: "guessing", phaseEndsAt: data.phaseEndsAt }
          : prev
      );
    const onRoundResult = (data) =>
      setGame({
        ...NEW_GAME,
        phase: "result",
        roundNumber: data.roundNumber,
        pattern: data.correctPattern,
        scores: data.scores,
      });
    const onSessionEnded = (data) =>
      setGame({ ...NEW_GAME, phase: "ended", leaderboard: data.leaderboard });
    const onDisconnect = (reason) => console.warn("[socket] disconnected:", reason);

    socket.on("connect", onConnect);
    socket.on("connect_error", onConnectError);
    socket.on("roomUpdate", onRoomUpdate);
    socket.on("sessionUpdate", onSessionUpdate);
    socket.on("sessionStarting", onSessionStarting);
    socket.on("showPattern", onShowPattern);
    socket.on("hidePattern", onHidePattern);
    socket.on("roundResult", onRoundResult);
    socket.on("sessionEnded", onSessionEnded);
    socket.on("disconnect", onDisconnect);

    return () => {
      socket.off("connect", onConnect);
      socket.off("connect_error", onConnectError);
      socket.off("roomUpdate", onRoomUpdate);
      socket.off("sessionUpdate", onSessionUpdate);
      socket.off("sessionStarting", onSessionStarting);
      socket.off("showPattern", onShowPattern);
      socket.off("hidePattern", onHidePattern);
      socket.off("roundResult", onRoundResult);
      socket.off("sessionEnded", onSessionEnded);
      socket.off("disconnect", onDisconnect);
      disconnectSocket();
    };
  }, [instanceId, discordUser]);

  const value = {
    room,
    players,
    spectators,
    isHost,
    session,
    game,
    myId: discordUser?.discordId,
  };

  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
};

export const useRoom = () => useContext(RoomContext);