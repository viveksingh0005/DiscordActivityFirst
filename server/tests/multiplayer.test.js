import { test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { createMultiplayer } from "../services/multiplayer.js";

const roomId = "room";
let game, views, points, sessions;

const at = (ms) => mock.timers.tick(ms);
const enter = (id) => game.connect({ roomId, id, name: id, avatar: null, socketId: `s-${id}` });
const drop = (id, timedOut) => game.disconnect({ roomId, id, socketId: `s-${id}`, timedOut });
const join = (id, resume) => game.join({ roomId, id, resume });
const leave = (id) => game.leave({ roomId, id });
const room = () => game.rooms.get(roomId);
const score = (id) => room().players.get(id).score;
const answer = (id, right = true, lock = true) => {
  const { board } = room().players.get(id);
  const correct = board.indexOf(room().target);
  const index = right ? correct : (correct + 1) % board.length;
  return game.pick({ roomId, id, round: room().round, index, lock });
};
const toMemorize = () => at(3000);
const toAnswer = () => at(15000);
const endRound = () => at(10300);
const start = (...ids) => ids.forEach((id) => { enter(id); join(id); });

beforeEach(() => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  views = {}; points = {}; sessions = [];
  game = createMultiplayer({
    send: ([socketId], state) => { views[socketId.slice(2)] = state; },
    savePoints: (id, delta) => { points[id] = (points[id] || 0) + delta; },
    saveSession: (results) => sessions.push(results),
  });
});
afterEach(() => mock.timers.reset());

test("starts by itself when the second player joins", () => {
  start("a");
  assert.equal(views.a.phase, "waiting");
  start("b");
  assert.equal(views.a.phase, "countdown");
  toMemorize();
  assert.equal(views.a.phase, "memorize");
  assert.equal(new Set(views.a.board).size, 9);
  assert.deepEqual([...views.a.board].sort(), [...views.b.board].sort());
  assert.equal(views.a.target, undefined);
});

test("gives 6 for right and takes 1 for wrong or no answer", () => {
  start("a", "b", "c", "d"); toMemorize();
  assert.ok(answer("a").error, "no answers while the numbers show");
  toAnswer();
  assert.equal(views.a.board, undefined);
  assert.ok(views.a.target);
  answer("a");
  answer("b", false);
  answer("d", true, false);
  assert.ok(answer("a", false).error, "a locked answer can't change");
  endRound();
  assert.deepEqual(points, { a: 6, b: -1, c: -1, d: 6 });
  assert.equal(views.a.phase, "countdown");
  assert.equal(views.a.round, 2);
  assert.equal(views.c.players.find((p) => p.id === "c").last.kind, "none");
});

test("rounds 9 and 10 use 16 numbers and give 8", () => {
  start("a", "b");
  for (let round = 1; round <= 10; round += 1) {
    const [size, gain] = round >= 9 ? [16, 8] : [9, 6];
    assert.equal(views.a.gridSize, size);
    assert.equal(views.a.points, gain);
    // The countdown still shows the board of the round before it
    if (round === 9) assert.equal(views.a.reveal.gridSize, 9);
    toMemorize();
    assert.equal(views.a.board.length, size);
    toAnswer();
    const before = score("a");
    const last = size - 1;
    assert.ok(game.pick({ roomId, id: "a", round, index: last }).ok);
    assert.ok(game.pick({ roomId, id: "a", round, index: size }).error);
    answer("a"); answer("b", false); endRound();
    assert.equal(score("a") - before, gain);
    assert.equal(points.b, -round);
  }
});

test("ignores bad answers", () => {
  start("a", "b"); toMemorize(); toAnswer();
  for (const index of [undefined, null, -1, 9, 1.5, "3", {}]) {
    assert.ok(game.pick({ roomId, id: "a", round: 1, index }).error);
  }
  assert.ok(game.pick({ roomId, id: "a", round: 2, index: 1 }).error);
  assert.ok(game.pick({ roomId, id: "nobody", round: 1, index: 1 }).error);
  assert.ok(game.pick({ roomId: "none", id: "a", round: 1, index: 1 }).error);
});

test("quitting costs 1 during a round and nothing during the countdown", () => {
  start("a", "b", "c", "d");
  leave("d");
  toMemorize();
  leave("c");
  assert.deepEqual(points, { c: -1 });
  toAnswer(); answer("a"); leave("a");
  assert.equal(points.a, -1);
  endRound();
  assert.deepEqual(points, { a: -1, b: -1, c: -1 });
  assert.equal(views.d.me.status, "none");
});

test("someone joining during a round plays from the next one", () => {
  start("a", "b"); toMemorize();
  start("c");
  assert.equal(views.c.me.status, "queued");
  assert.equal(views.c.board, undefined);
  toAnswer();
  assert.equal(views.c.target, undefined);
  endRound();
  assert.equal(views.c.me.status, "playing");
  assert.equal(points.c, undefined);
  toMemorize();
  assert.equal(views.c.board.length, 9);
});

test("someone who quit keeps their score when they rejoin", () => {
  start("a", "b", "c"); toMemorize(); toAnswer(); answer("a"); endRound();
  leave("a"); join("a");
  assert.equal(score("a"), 6);
});

test("ten rounds, then continue starts a new session at 0", () => {
  start("a", "b", "c");
  for (let i = 0; i < 10; i += 1) { toMemorize(); toAnswer(); answer("a"); endRound(); }
  assert.equal(views.a.phase, "final");
  assert.equal(score("a"), 8 * 6 + 2 * 8);
  assert.deepEqual(sessions, [[
    { id: "a", won: true }, { id: "b", won: false }, { id: "c", won: false },
  ]]);
  join("a", true);
  assert.equal(views.a.me.status, "final", "a reconnect is not Continue");
  join("a"); join("b");
  assert.equal(views.a.phase, "final", "c has not decided yet");
  leave("c");
  assert.equal(views.a.phase, "countdown");
  assert.equal(views.a.round, 1);
  assert.equal(score("a"), 0);
  assert.equal(views.c.me.status, "none");
  assert.equal(points.c, -10, "leaving the final screen is free");
});

test("one Continue waits for another player, silence goes home", () => {
  start("a", "b");
  for (let i = 0; i < 10; i += 1) { toMemorize(); toAnswer(); endRound(); }
  assert.ok(sessions[0].every((r) => !r.won), "nobody wins below 0");
  join("a"); at(15000);
  assert.equal(views.a.phase, "waiting");
  assert.equal(views.a.me.status, "queued");
  assert.equal(views.b.me.status, "none");
  join("b");
  assert.equal(views.a.phase, "countdown");
});

test("a lone player waits 30 seconds, then the session ends free of charge", () => {
  start("a", "b"); toMemorize(); toAnswer(); answer("a"); leave("b"); endRound();
  assert.equal(views.a.phase, "countdown");
  at(3000);
  assert.equal(views.a.phase, "paused");
  join("b");
  assert.equal(views.a.phase, "countdown");
  leave("b"); at(3000); at(30000);
  assert.equal(views.a.phase, "final");
  assert.equal(points.a, 6);
  assert.equal(sessions[0].find((r) => r.id === "a").won, true);
});

test("leaving the very first countdown goes back to waiting", () => {
  start("a", "b"); leave("b"); at(3000);
  assert.equal(views.a.phase, "waiting");
  assert.equal(views.a.me.status, "queued");
  assert.equal(sessions.length, 0);
});

test("a lost connection costs one round, not more", () => {
  start("a", "b", "c"); toMemorize(); drop("c"); toAnswer(); endRound();
  assert.equal(points.c, -1);
  toMemorize(); toAnswer(); endRound();
  assert.equal(points.c, -1);
  enter("c"); join("c", true);
  assert.equal(views.c.me.status, "playing");
  assert.equal(score("c"), -1);
});

test("coming back within the round can still answer", () => {
  start("a", "b"); toMemorize(); drop("a"); toAnswer(); enter("a");
  assert.equal(views.a.me.status, "playing");
  answer("a"); endRound();
  assert.equal(points.a, 6);
});

test("a connection that died before the round began is not charged for it", () => {
  start("a", "b", "c"); toMemorize(); toAnswer(); endRound(); toMemorize();
  at(5000); drop("c", true); at(10000); endRound();
  assert.equal(points.c, -1);
});

test("holds at most 8 players", () => {
  const ids = [..."abcdefgh"];
  start(...ids);
  enter("i");
  assert.equal(join("i").error, "full");
  leave("a");
  assert.ok(join("i").ok);
});

test("shows who plays solo, and removes empty rooms", () => {
  enter("a"); enter("b");
  game.setScreen({ roomId, id: "b", screen: "solo" });
  assert.deepEqual(views.a.solo.map((p) => p.id), ["b"]);
  game.setScreen({ roomId, id: "b", screen: "junk" });
  drop("a"); drop("b"); at(10000);
  assert.equal(game.rooms.size, 0);
});

test("everyone vanishing mid-game cleans the room up", () => {
  start("a", "b"); toMemorize(); drop("a"); drop("b");
  for (let i = 0; i < 60; i += 1) at(1000);
  assert.equal(game.rooms.size, 0);
  assert.deepEqual(points, { a: -1, b: -1 });
});
