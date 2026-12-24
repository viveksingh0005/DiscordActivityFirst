import { test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import authMiddleware from "../middleware/authMiddleware.js";

const SECRET = "test-secret";
const sign = (options) => jwt.sign({ userId: "u1" }, SECRET, options);

const run = async (authorization) => {
  const req = { headers: { authorization } };
  const result = { user: undefined, status: null, passed: false };
  const res = {
    status: (code) => { result.status = code; return res; },
    json: () => res,
  };
  await authMiddleware(req, res, () => { result.passed = true; });
  return { ...result, user: req.user };
};

beforeEach(() => {
  process.env.JWT_SECRET = SECRET;
  mock.method(console, "error", () => {});
});
afterEach(() => mock.restoreAll());

test("lets a logged in player through", async () => {
  const user = { discordId: "1" };
  mock.method(User, "findById", async () => user);
  const result = await run(`Bearer ${sign()}`);
  assert.equal(result.passed, true);
  assert.equal(result.user, user);
});

test("refuses missing, broken, foreign and expired tokens", async () => {
  mock.method(User, "findById", async () => ({}));
  const tokens = [
    undefined,
    "Basic abc",
    "Bearer ",
    "Bearer junk",
    `Bearer ${jwt.sign({ userId: "u1" }, "other")}`,
    `Bearer ${sign({ expiresIn: -10 })}`,
  ];
  for (const token of tokens) {
    const result = await run(token);
    assert.equal(result.status, 401, String(token));
    assert.equal(result.passed, false);
  }
});

test("refuses a player who no longer exists", async () => {
  mock.method(User, "findById", async () => null);
  assert.equal((await run(`Bearer ${sign()}`)).status, 401);
});

test("a database problem is not reported as an expired login", async () => {
  mock.method(User, "findById", async () => { throw new Error("database down"); });
  assert.equal((await run(`Bearer ${sign()}`)).status, 500);
});
