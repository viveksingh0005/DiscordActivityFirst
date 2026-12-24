import mongoose from "mongoose";
import Game from "../models/Game.js";
import User from "../models/User.js";

const GRID_SIZE = 9;
const WIN_POINTS = 10;

// Keep these in step with the timers in client/src/components/RandomNumberGenerator.jsx
const MEMORIZE_MS = 20 * 1000;
const ANSWER_MS = 30 * 1000;
// Allows for network delay, so an answer sent at the last second still counts
const GRACE_MS = 5 * 1000;
// Timers on the client and server never match exactly
const EARLY_TOLERANCE_MS = 1000;

const isValidSelection = (selectedIndexes) =>
  Array.isArray(selectedIndexes) &&
  selectedIndexes.length <= GRID_SIZE &&
  new Set(selectedIndexes).size === selectedIndexes.length &&
  selectedIndexes.every(
    (index) => Number.isInteger(index) && index >= 0 && index < GRID_SIZE
  );

// Ends the game and updates the player's stats. Only the request that actually
// moves the game out of "active" changes the stats, so repeated or parallel
// requests can never count one game twice.
const finishGame = async ({ gameId, playerId, won }) => {
  const finished = await Game.findOneAndUpdate(
    { _id: gameId, player: playerId, status: "active" },
    { status: won ? "won" : "lost", pointsAwarded: won }
  );

  if (!finished) return null;

  return User.findByIdAndUpdate(
    playerId,
    {
      $inc: {
        gamesPlayed: 1,
        gamesWon: won ? 1 : 0,
        points: won ? WIN_POINTS : 0,
      },
    },
    { returnDocument: "after" }
  );
};

const stats = (user) => ({
  points: user.points,
  gamesPlayed: user.gamesPlayed,
  gamesWon: user.gamesWon,
});

// The result of a game that was already over, e.g. when the client retries
// because the first response got lost
const sendFinishedGame = async (res, gameId, playerId) => {
  const [game, user] = await Promise.all([
    Game.findById(gameId),
    User.findById(playerId),
  ]);
  const won = game.status === "won";

  return res.json({
    result: won ? "win" : "lose",
    message: "This game has already ended",
    alreadyEnded: true,
    pointsEarned: won ? WIN_POINTS : 0,
    ...stats(user),
  });
};

// A game the player walked away from (closed the app, refreshed) counts as a loss.
// Games from before the answer deadline existed are closed without touching stats.
const closeAbandonedGames = async (playerId) => {
  const openGames = await Game.find({ player: playerId, status: "active" });

  for (const game of openGames) {
    if (game.expiresAt) {
      await finishGame({ gameId: game._id, playerId, won: false });
    } else {
      await Game.updateOne(
        { _id: game._id, status: "active" },
        { status: "lost" }
      );
    }
  }
};

export const startGame = async (req, res) => {
  try {
    await closeAbandonedGames(req.user._id);

    // Generate 9 random numbers
    const numbers = Array.from(
      { length: GRID_SIZE },
      () => Math.floor(Math.random() * 20) + 1
    );

    // Choose 2 or 3 numbers
    const count = Math.random() > 0.5 ? 2 : 3;

    const targetIndexes = [];

    while (targetIndexes.length < count) {
      const index = Math.floor(Math.random() * GRID_SIZE);

      if (!targetIndexes.includes(index)) {
        targetIndexes.push(index);
      }
    }

    // Calculate target sum
    const targetSum = targetIndexes.reduce(
      (sum, index) => sum + numbers[index],
      0
    );

    // Save game in MongoDB
    const game = await Game.create({
      player: req.user._id,
      numbers,
      targetSum,
      targetIndexes,
      expiresAt: new Date(Date.now() + MEMORIZE_MS + ANSWER_MS + GRACE_MS),
    });

    res.json({
      message: "Game started",

      gameId: game._id,

      numbers: game.numbers,

      targetSum: game.targetSum,
    });

  } catch (error) {
    console.error("Start game error:", error);

    res.status(500).json({
      message: "Failed to start game",
    });
  }
};

export const submitAnswer = async (req, res) => {
  try {
    const { gameId, selectedIndexes } = req.body || {};

    // 1. Validate input. An empty selection is allowed: it is what the client
    // sends when the time runs out before anything was picked.
    if (!mongoose.isValidObjectId(gameId) || !isValidSelection(selectedIndexes)) {
      return res.status(400).json({
        message: "A valid game ID and selected indexes are required",
      });
    }

    // 2. Find the game
    const game = await Game.findOne({
      _id: gameId,
      player: req.user._id,
    });

    if (!game) {
      return res.status(404).json({
        message: "Game not found",
      });
    }

    if (game.status !== "active") {
      return sendFinishedGame(res, game._id, req.user._id);
    }

    // 3. Nobody can answer while the numbers are still on screen
    const elapsed = Date.now() - game.createdAt.getTime();

    if (elapsed < MEMORIZE_MS - EARLY_TOLERANCE_MS) {
      return res.status(400).json({
        message: "Wait until the numbers are hidden",
      });
    }

    // 4. Check the answer
    const timedOut = Boolean(game.expiresAt) && Date.now() > game.expiresAt.getTime();

    const selectedSum = selectedIndexes.reduce(
      (sum, index) => sum + game.numbers[index],
      0
    );

    const won = !timedOut && selectedSum === game.targetSum;

    // 5. Save the result
    const user = await finishGame({
      gameId: game._id,
      playerId: req.user._id,
      won,
    });

    if (!user) {
      return sendFinishedGame(res, game._id, req.user._id);
    }

    return res.json({
      result: won ? "win" : "lose",
      message: won ? "🎉 You won!" : timedOut ? "⏰ Time's up" : "❌ Wrong answer",
      pointsEarned: won ? WIN_POINTS : 0,
      ...stats(user),
    });

  } catch (error) {
    console.error("Submit answer error:", error);

    res.status(500).json({
      message: "Failed to check answer",
    });
  }
};

export const forfeitGame = async (req, res) => {
  try {
    const { gameId } = req.body || {};

    if (!mongoose.isValidObjectId(gameId)) {
      return res.status(400).json({
        message: "A valid game ID is required",
      });
    }

    const game = await Game.findOne({
      _id: gameId,
      player: req.user._id,
    });

    if (!game) {
      return res.status(404).json({
        message: "Game not found",
      });
    }

    const user = await finishGame({
      gameId: game._id,
      playerId: req.user._id,
      won: false,
    });

    if (!user) {
      return sendFinishedGame(res, game._id, req.user._id);
    }

    return res.json({
      result: "lose",
      message: "Game forfeited",
      pointsEarned: 0,
      ...stats(user),
    });
  } catch (error) {
    console.error("Forfeit game error:", error);

    res.status(500).json({
      message: "Failed to forfeit game",
    });
  }
};
