import { io } from "socket.io-client";

// Discord ke andar direct backend URL blocked hota hai — hamesha
// current origin (jo Discord ka proxy domain hai) ke through jaana hai
const SOCKET_URL = window.location.origin;

// autoConnect: false — we connect manually once we have the Discord user + instanceId ready
export const socket = io(SOCKET_URL, {
  path: "/.proxy/socketio/ws", // 👈 yeh naya hai — /.proxy/ prefix zaroori hai Discord proxy ke liye
  autoConnect: false,
  withCredentials: true,
  transports: ["polling"], // polling fallback rakha, agar websocket fail ho to bhi try kare
});


// Call this once, after Discord auth + instanceId are available
export const connectSocket = (instanceId) => {
  if (socket.connected) return;

  // Read again on every reconnect. The server gets the player's identity from the token.
  socket.auth = (send) =>
    send({ instanceId, token: localStorage.getItem("token") });

  socket.connect();
};

export const disconnectSocket = () => {
  if (socket.connected) socket.disconnect();
};
