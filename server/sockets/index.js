import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { createMultiplayer } from "../services/multiplayer.js";
import { savePoints, saveSession } from "../services/multiplayerScores.js";
import { registerMultiplayerHandlers } from "./multiplayerHandlers.js";

const allowedOrigins = [
  "https://client-ux1k.vercel.app",
  /\.discordsays\.com$/,
];

const corsOriginCheck = (origin, callback) => {
  if (!origin) return callback(null, true);

  const isAllowed = allowedOrigins.some((allowed) =>
    typeof allowed === "string" ? allowed === origin : allowed.test(origin)
  );

  if (isAllowed) {
    callback(null, true);
  } else {
    callback(new Error("Not allowed by CORS"));
  }
};

export const initSocket = (httpServer) => {
  const io = new Server(httpServer, {
    path: "/ws",
    transports: ["polling"],
    // Notice a closed app within about 10 seconds instead of 45
    pingInterval: 5000,
    pingTimeout: 6000,
    cors: {
      origin: corsOriginCheck,   // 👈 badla — "*" hataya, function use kiya
      credentials: true,
    },
  });

   io.engine.on("connection_error", (err) => {
    console.log("Engine connection_error:", {
      code: err.code,
      message: err.message,
      context: err.context,
    });
  });

  
  io.engine.on("initial_headers", (headers, req) => {
    console.log("[engine.io] initial_headers for:", req.url, "| origin:", req.headers.origin);
  });

  // The login token says who this is. Nothing else the client sends about its
  // identity is trusted.
  io.use(async (socket, next) => {
    const { instanceId, token } = socket.handshake.auth || {};

    if (typeof instanceId !== "string" || !instanceId || instanceId.length > 200) {
      return next(new Error("Missing instanceId"));
    }

    try {
      const { userId } = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(userId);
      if (!user) return next(new Error("User not found"));

      socket.data.instanceId = instanceId;
      socket.data.discordId = user.discordId;
      socket.data.name = user.globalName || user.username;
      socket.data.avatar = user.avatar || null;
      next();
    } catch {
      next(new Error("Login expired"));
    }
  });

  const game = createMultiplayer({
    send: (socketIds, state) => io.to(socketIds).emit("state", state),
    savePoints,
    saveSession,
  });

  io.on("connection", (socket) => registerMultiplayerHandlers(game, socket));

  return io;
};