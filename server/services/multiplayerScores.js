import User from "../models/User.js";

// Adds (or takes away) points. The total never drops below 0.
export const savePoints = async (discordId, delta) => {
  try {
    await User.updateOne(
      { discordId },
      [
        {
          $set: {
            points: { $max: [0, { $add: [{ $ifNull: ["$points", 0] }, delta] }] },
          },
        },
      ],
      { updatePipeline: true }
    );
  } catch (error) {
    console.error("Save multiplayer points error:", error);
  }
};

// A session of up to 10 rounds counts as one game
export const saveSession = async (results) => {
  try {
    await User.bulkWrite(
      results.map(({ id, won }) => ({
        updateOne: {
          filter: { discordId: id },
          update: { $inc: { gamesPlayed: 1, gamesWon: won ? 1 : 0 } },
        },
      }))
    );
  } catch (error) {
    console.error("Save multiplayer session error:", error);
  }
};
