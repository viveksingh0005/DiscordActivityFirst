// The live multiplayer game. Rooms exist only in memory, one per Discord
// activity instance, so this works with a single server process. Only points and
// game counts go to the database, through the two save functions passed in.
//
// A room moves through these phases:
//   waiting -> countdown -> memorize -> answer -> countdown ... -> final -> waiting
// "paused" replaces the countdown when fewer than two players are left.

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 8;
const TOTAL_ROUNDS = 10;
const PENALTY_POINTS = -1;
const MAX_NUMBER = 50;

// The last two rounds are bigger and worth more
const NORMAL = { gridSize: 9, points: 6 };
const BONUS = { gridSize: 16, points: 8 };
const BONUS_FROM_ROUND = 9;
const rulesFor = (round) => (round >= BONUS_FROM_ROUND ? BONUS : NORMAL);

const TIMES = {
  countdown: 3000,
  memorize: 15000,
  answer: 10000,
  // An answer sent in the last moment still has to travel to the server
  answerGrace: 300,
  paused: 30000,
  final: 15000,
  // How long someone who lost their connection still shows up as present
  offline: 10000,
};

const shuffle = (list) => {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

const pickNumbers = (count) =>
  shuffle(Array.from({ length: MAX_NUMBER }, (_, i) => i + 1)).slice(0, count);

export const createMultiplayer = ({ send, savePoints, saveSession, times = {} }) => {
  const T = { ...TIMES, ...times };
  const rooms = new Map();

  // =========================
  // WHAT EACH PERSON SEES
  // =========================

  const isOnline = (room, id) => Boolean(room.people.get(id)?.sockets.size);
  const activePlayers = (room) => [...room.players.values()].filter((p) => p.active);
  const inRound = (room) => room.phase === "memorize" || room.phase === "answer";

  const statusOf = (room, id) => {
    if (room.queue.has(id)) return "queued";
    const player = room.players.get(id);
    if (!player?.active || player.dismissed) return "none";
    return room.phase === "final" ? "final" : "playing";
  };

  // Everyone who holds one of the room's seats
  const seats = (room) =>
    new Set([
      ...room.queue,
      ...activePlayers(room).filter((p) => !p.dismissed).map((p) => p.id),
    ]);

  const standings = (room) => {
    const sorted = [...room.players.values()].sort(
      (a, b) => b.active - a.active || b.score - a.score
    );
    return sorted.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      score: p.score,
      correct: p.correct,
      joinedRound: p.joinedRound,
      active: p.active,
      locked: p.locked,
      last: p.last,
      rank: p.active
        ? 1 + sorted.filter((o) => o.active && o.score > p.score).length
        : null,
    }));
  };

  const viewFor = (room, id, shared) => {
    const player = room.players.get(id);
    const playing = Boolean(player?.active);
    const view = {
      ...shared,
      msLeft: Math.max(0, room.endsAt - Date.now()),
      me: {
        id,
        status: statusOf(room, id),
        inSession: playing && !player.dismissed,
        pick: player?.pick ?? null,
        locked: Boolean(player?.locked),
      },
    };

    // The numbers never leave the server once they are hidden
    if (playing && room.phase === "memorize") view.board = player.board;
    if (playing && room.phase === "answer") view.target = room.target;
    if (playing && player.reveal && ["countdown", "paused", "final"].includes(room.phase)) {
      view.reveal = player.reveal;
    }
    return view;
  };

  const broadcast = (room) => {
    if (room.people.size === 0 && room.phase === "waiting") {
      rooms.delete(room.id);
      return;
    }

    const person = (id) => {
      const { name, avatar } = room.people.get(id) || room.players.get(id);
      return { id, name, avatar };
    };
    const shared = {
      phase: room.phase,
      round: room.round,
      totalRounds: TOTAL_ROUNDS,
      ...rulesFor(room.round),
      rules: { normal: NORMAL, bonus: BONUS, bonusFromRound: BONUS_FROM_ROUND },
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
      msTotal: room.duration,
      answerMs: T.answer,
      players: standings(room),
      queue: [...room.queue].map(person),
      multiplayer: [...seats(room)].map(person),
      solo: [...room.people.values()]
        .filter((p) => p.screen === "solo" && statusOf(room, p.id) === "none")
        .map((p) => person(p.id)),
    };

    for (const { id, sockets } of room.people.values()) {
      if (sockets.size) send([...sockets], viewFor(room, id, shared));
    }
  };

  // =========================
  // PHASES
  // =========================

  const setPhase = (room, phase, duration, next, grace = 0) => {
    clearTimeout(room.timer);
    room.phase = phase;
    room.duration = duration;
    room.endsAt = Date.now() + duration;
    room.timer = next ? setTimeout(() => next(room), duration + grace) : null;
  };

  const seatPlayer = (room, id) => {
    const existing = room.players.get(id);
    if (existing) {
      // Someone who left and came back keeps the score of this session
      Object.assign(existing, { active: true, last: null, reveal: null });
      return;
    }
    const { name, avatar } = room.people.get(id);
    room.players.set(id, {
      id,
      name,
      avatar,
      score: 0,
      correct: 0,
      rounds: 0,
      joinedRound: room.round,
      active: true,
      dismissed: false,
      board: [],
      pick: null,
      locked: false,
      last: null,
      reveal: null,
    });
  };

  const seatQueue = (room) => {
    for (const id of room.queue) {
      if (isOnline(room, id)) seatPlayer(room, id);
    }
    room.queue.clear();
  };

  const toWaiting = (room) => {
    room.players.clear();
    room.round = 0;
    setPhase(room, "waiting", 0, null);
  };

  const startIfReady = (room) => {
    const ready = [...room.queue].filter((id) => isOnline(room, id));
    if (room.phase !== "waiting" || ready.length < MIN_PLAYERS) return;

    room.players.clear();
    room.round = 1;
    startCountdown(room);
  };

  const startCountdown = (room) => {
    seatQueue(room);
    for (const player of room.players.values()) {
      Object.assign(player, { pick: null, locked: false });
    }
    setPhase(room, "countdown", T.countdown, afterCountdown);
  };

  const afterCountdown = (room) => {
    for (const player of activePlayers(room)) {
      if (!isOnline(room, player.id)) player.active = false;
    }

    if (activePlayers(room).length >= MIN_PLAYERS) startRound(room);
    else notEnoughPlayers(room);
    broadcast(room);
  };

  const notEnoughPlayers = (room) => {
    const left = activePlayers(room);

    if (left.length === 0) {
      endSession(room);
    } else if ([...room.players.values()].every((p) => p.rounds === 0)) {
      // Nothing was played yet, so go back to waiting for a second player
      left.forEach((p) => room.queue.add(p.id));
      toWaiting(room);
    } else {
      setPhase(room, "paused", T.paused, (r) => {
        endSession(r);
        broadcast(r);
      });
    }
  };

  const startRound = (room) => {
    const numbers = pickNumbers(rulesFor(room.round).gridSize);
    room.target = numbers[Math.floor(Math.random() * numbers.length)];
    room.roundStartedAt = Date.now();

    // Same numbers for everyone but in different places, so calling out a
    // letter in voice chat doesn't give the answer away
    for (const player of activePlayers(room)) {
      Object.assign(player, {
        board: shuffle(numbers),
        pick: null,
        locked: false,
        last: null,
        reveal: null,
      });
      player.rounds += 1;
    }

    setPhase(room, "memorize", T.memorize, (r) => {
      setPhase(r, "answer", T.answer, finishRound, T.answerGrace);
      broadcast(r);
    });
  };

  const award = (player, delta, kind) => {
    player.score += delta;
    player.last = { delta, kind };
    savePoints(player.id, delta);
  };

  const finishRound = (room) => {
    for (const player of activePlayers(room)) {
      const correctIndex = player.board.indexOf(room.target);

      if (player.pick === correctIndex) {
        player.correct += 1;
        award(player, rulesFor(room.round).points, "correct");
      } else {
        award(player, PENALTY_POINTS, player.pick === null ? "none" : "wrong");
      }
      player.reveal = {
        target: room.target,
        correctIndex,
        pick: player.pick,
        gridSize: player.board.length,
      };

      if (!isOnline(room, player.id)) player.active = false;
    }

    advance(room);
    broadcast(room);
  };

  const advance = (room) => {
    if (room.round >= TOTAL_ROUNDS) {
      endSession(room);
      return;
    }
    room.round += 1;
    startCountdown(room);
  };

  const endSession = (room) => {
    const played = [...room.players.values()].filter((p) => p.rounds > 0);
    const best = Math.max(...played.filter((p) => p.active).map((p) => p.score));

    if (played.length > 0) {
      saveSession(
        played.map((p) => ({
          id: p.id,
          won: p.active && p.score === best && best > 0,
        }))
      );
    }

    if (activePlayers(room).length === 0) {
      toWaiting(room);
      startIfReady(room);
      return;
    }
    setPhase(room, "final", T.final, afterFinal);
  };

  const afterFinal = (room) => {
    toWaiting(room);
    startIfReady(room);
    broadcast(room);
  };

  // =========================
  // WHAT PEOPLE DO
  // =========================

  // Moves on early when nobody has anything left to decide or play
  const settle = (room) => {
    if (room.phase === "waiting") startIfReady(room);

    if (room.phase === "final") {
      const undecided = activePlayers(room).some(
        (p) => !p.dismissed && !room.queue.has(p.id) && isOnline(room, p.id)
      );
      if (!undecided) {
        toWaiting(room);
        startIfReady(room);
      }
    }

    if (inRound(room) && activePlayers(room).length === 0) endSession(room);
    if (room.phase === "paused" && activePlayers(room).length === 0) endSession(room);
  };

  const connect = ({ roomId, id, name, avatar, socketId }) => {
    let room = rooms.get(roomId);
    if (!room) {
      room = {
        id: roomId,
        people: new Map(),
        players: new Map(),
        queue: new Set(),
        phase: "waiting",
        round: 0,
        duration: 0,
        endsAt: 0,
        timer: null,
      };
      rooms.set(roomId, room);
    }

    const person = room.people.get(id) || { id, sockets: new Set(), screen: "home" };
    clearTimeout(person.offlineTimer);
    Object.assign(person, { name, avatar, lastSeen: Date.now() });
    person.sockets.add(socketId);
    room.people.set(id, person);

    settle(room);
    broadcast(room);
  };

  const disconnect = ({ roomId, id, socketId, timedOut = false }) => {
    const room = rooms.get(roomId);
    const person = room?.people.get(id);
    if (!person) return;

    person.sockets.delete(socketId);
    if (person.sockets.size > 0) return;

    // A dead connection is only noticed after a few seconds. If it was already
    // gone when this round began, the round doesn't count against the player.
    const player = room.players.get(id);
    if (
      timedOut &&
      inRound(room) &&
      player?.active &&
      person.lastSeen < room.roundStartedAt
    ) {
      player.active = false;
      player.rounds -= 1;
    }

    person.offlineTimer = setTimeout(() => {
      room.people.delete(id);
      room.queue.delete(id);
      settle(room);
      broadcast(room);
    }, T.offline);

    settle(room);
    broadcast(room);
  };

  const seen = ({ roomId, id }) => {
    const person = rooms.get(roomId)?.people.get(id);
    if (person) person.lastSeen = Date.now();
  };

  // "resume" is a reconnect, which must not count as pressing Continue
  const join = ({ roomId, id, resume = false }) => {
    const room = rooms.get(roomId);
    if (!room?.people.has(id)) return { error: "Not connected" };

    const status = statusOf(room, id);
    if (status === "playing" || status === "queued") return { ok: true };
    if (status === "final" && resume) return { ok: true };
    if (!seats(room).has(id) && seats(room).size >= MAX_PLAYERS) {
      return { error: "full" };
    }

    if (room.phase === "countdown") {
      seatPlayer(room, id);
    } else {
      room.queue.add(id);
      if (room.phase === "paused") startCountdown(room);
    }

    settle(room);
    broadcast(room);
    return { ok: true };
  };

  const leave = ({ roomId, id }) => {
    const room = rooms.get(roomId);
    if (!room) return { ok: true };

    room.queue.delete(id);
    const player = room.players.get(id);

    if (player?.active) {
      if (room.phase === "final") {
        player.dismissed = true;
      } else {
        if (inRound(room)) award(player, PENALTY_POINTS, "quit");
        player.active = false;
      }
    }

    settle(room);
    broadcast(room);
    return { ok: true };
  };

  const pick = ({ roomId, id, round, index, lock }) => {
    const room = rooms.get(roomId);
    const player = room?.players.get(id);

    if (
      !player?.active ||
      room.phase !== "answer" ||
      room.round !== round ||
      player.locked ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= player.board.length
    ) {
      return { error: "Answer not accepted" };
    }

    player.pick = index;
    if (lock === true) {
      player.locked = true;
      broadcast(room);
    }
    return { ok: true };
  };

  const setScreen = ({ roomId, id, screen }) => {
    const room = rooms.get(roomId);
    const person = room?.people.get(id);
    if (!person || !["home", "solo", "other"].includes(screen)) return;
    if (person.screen === screen) return;

    person.screen = screen;
    broadcast(room);
  };

  return { connect, disconnect, seen, join, leave, pick, setScreen, rooms };
};
