import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { socket, connectSocket, disconnectSocket } from "../socket/socket";
import { RoomContext } from "./RoomContext";

const RETRY_MS = 5000;

// What the others see on their Home page
const screenFor = (path) =>
  path === "/" ? "home" : path === "/game" ? "solo" : "other";

export const RoomProvider = ({ children, instanceId }) => {
  const { pathname } = useLocation();
  // The latest state from the server, or null while there is no connection
  const [state, setState] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!instanceId) return;

    let retryTimer;

    const onState = (next) => {
      setError("");
      // The server sends the time left, not a clock time, so a wrong clock on
      // the player's device doesn't matter
      setState({ ...next, endsAt: Date.now() + next.msLeft });
    };
    const onDisconnect = () => setState(null);
    const onConnectError = (err) => {
      console.error("Multiplayer connection error:", err.message);
      if (err.message === "Login expired") {
        setError("Your login has expired. Close the activity and open it again.");
        return;
      }
      setError("Can't reach the game server. Trying again...");

      // socket.io retries a lost connection itself, but not one that the server refused
      if (!socket.active) {
        clearTimeout(retryTimer);
        retryTimer = setTimeout(() => connectSocket(instanceId), RETRY_MS);
      }
    };

    socket.on("state", onState);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    connectSocket(instanceId);

    return () => {
      clearTimeout(retryTimer);
      socket.off("state", onState);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      disconnectSocket();
    };
  }, [instanceId]);

  const connected = state !== null;

  useEffect(() => {
    if (connected) socket.emit("screen", { screen: screenFor(pathname) });
  }, [connected, pathname]);

  // Resolves with the server's answer, or an error when none comes
  const ask = useCallback(async (event, data = {}) => {
    try {
      return await socket.timeout(5000).emitWithAck(event, data);
    } catch {
      return { error: "No answer from the game server" };
    }
  }, []);

  return (
    <RoomContext.Provider value={{ state, connected, error, ask }}>
      {children}
    </RoomContext.Provider>
  );
};
