// Clients can send anything, so a bad message is ignored and never throws
export const registerMultiplayerHandlers = (game, socket) => {
  const { instanceId: roomId, discordId: id, name, avatar } = socket.data;
  const who = { roomId, id };

  const on = (event, handler) =>
    socket.on(event, (...args) => {
      const reply = args.at(-1);
      const data = args[0] && typeof args[0] === "object" ? args[0] : {};
      const result = handler(data);
      if (typeof reply === "function") reply(result);
    });

  on("join", ({ resume }) => game.join({ ...who, resume: resume === true }));
  on("leave", () => game.leave(who));
  on("pick", ({ round, index, lock }) => game.pick({ ...who, round, index, lock }));
  on("screen", ({ screen }) => game.setScreen({ ...who, screen }));

  socket.conn.on("packet", () => game.seen(who));
  socket.on("disconnect", (reason) =>
    game.disconnect({
      ...who,
      socketId: socket.id,
      timedOut: reason === "ping timeout",
    })
  );

  game.connect({ ...who, name, avatar, socketId: socket.id });
};
