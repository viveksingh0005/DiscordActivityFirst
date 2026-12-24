import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { createMultiplayer } from "../services/multiplayer.js";

// Plays random games (joining, leaving, losing the connection, bad answers) and
// checks after every step that the rules still hold. A failure names its seed,
// and the same seed always replays the same game.

const GAMES = 300;
const STEPS = 200;
const roomId = "room";
const IN_ROUND = ["memorize", "answer"];

const seededRandom = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const playRandomGame = (seed) => {
  const random = seededRandom(seed);
  const pickFrom = (list) => list[Math.floor(random() * list.length)];

  const ids = Array.from({ length: 2 + Math.floor(random() * 9) }, (_, i) => `p${i}`);
  const sockets = new Map(ids.map((id) => [id, []]));
  const views = new Map();
  let saved = {};
  let charged = new Set();
  let nextSocket = 0;

  const room = () => game.rooms.get(roomId);
  const game = createMultiplayer({
    send: (socketIds, view) => socketIds.forEach((s) => views.set(s, view)),
    savePoints: (id, delta) => {
      assert.ok(IN_ROUND.includes(room().phase), `points changed during ${room().phase}`);
      const key = `${id} round ${room().round}`;
      assert.ok(!charged.has(key), `points changed twice for ${key}`);
      charged.add(key);
      saved[id] = (saved[id] || 0) + delta;
    },
    saveSession: () => {
      for (const p of room().players.values()) assert.equal(p.score, saved[p.id] || 0);
      saved = {};
      charged = new Set();
    },
  });

  const steps = {
    connect: (id) => {
      const socketId = `s${nextSocket++}`;
      sockets.get(id).push(socketId);
      game.connect({ roomId, id, name: id, avatar: null, socketId });
    },
    disconnect: (id) => {
      const socketId = sockets.get(id).pop();
      if (!socketId) return;
      views.delete(socketId);
      game.disconnect({ roomId, id, socketId, timedOut: random() < 0.5 });
    },
    join: (id) => game.join({ roomId, id, resume: random() < 0.3 }),
    leave: (id) => game.leave({ roomId, id }),
    pick: (id) => {
      const index = pickFrom([0, 3, 7, 15, -1, 16, 1.5, "3", null, undefined, NaN, {}]);
      const reply = game.pick({ roomId, id, round: room()?.round, index, lock: random() < 0.5 });
      if (![0, 3, 7].includes(index) && !(index === 15 && room()?.round >= 9)) {
        assert.ok(reply.error);
      }
    },
    screen: (id) => game.setScreen({ roomId, id, screen: pickFrom(["home", "solo", "x", null]) }),
    wait: () => mock.timers.tick(pickFrom([50, 1500, 3000, 10000, 10300, 15000, 30000])),
  };
  const order = ["connect", "join", "join", "pick", "pick", "wait", "wait", "disconnect", "leave", "screen"];

  const checkRules = () => {
    if (!room()) return;
    const { phase, round, players, queue, people } = room();
    const active = [...players.values()].filter((p) => p.active);
    const seated = new Set([...queue, ...active.filter((p) => !p.dismissed).map((p) => p.id)]);

    assert.ok(seated.size <= 8, "more than 8 players");
    if (phase === "waiting") {
      const ready = [...queue].filter((id) => people.get(id)?.sockets.size);
      assert.ok(ready.length < 2, "two players are ready but nothing started");
    } else {
      assert.ok(round >= 1 && round <= 10, `round ${round}`);
      assert.ok(room().endsAt + 300 >= Date.now(), `stuck in ${phase}`);
    }
    if ([...IN_ROUND, "paused"].includes(phase)) assert.ok(active.length > 0, `nobody in ${phase}`);

    for (const view of views.values()) {
      assert.equal(view.phase, phase, "someone sees an old phase");
      if (view.board) assert.equal(phase, "memorize", "numbers visible after the memorize time");
      if (view.target !== undefined) assert.equal(phase, "answer", "target visible too early");
      if (view.reveal) assert.ok(!IN_ROUND.includes(phase), "answer revealed during a round");
    }
  };

  for (let i = 0; i < STEPS; i += 1) {
    steps[pickFrom(order)](pickFrom(ids));
    checkRules();
  }

  for (const id of ids) while (sockets.get(id).length) steps.disconnect(id);
  for (let i = 0; i < 5; i += 1) mock.timers.tick(30000);
  assert.equal(game.rooms.size, 0, "the empty room was not removed");
};

test(`the rules hold in ${GAMES} random games`, () => {
  for (let seed = 1; seed <= GAMES; seed += 1) {
    mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
    try {
      mock.method(Math, "random", seededRandom(-seed));
      playRandomGame(seed);
    } catch (error) {
      error.message = `seed ${seed}: ${error.message}`;
      throw error;
    } finally {
      mock.reset();
      mock.timers.reset();
    }
  }
});
