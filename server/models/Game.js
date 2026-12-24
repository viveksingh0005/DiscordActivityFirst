import mongoose from "mongoose";

const gameSchema = new mongoose.Schema(
  {
    player: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    numbers: {
      type: [Number],
      required: true,
    },

    // The number the player has to find once the board is hidden
    targetNumber: {
      type: Number,
      required: true,
    },

    status: {
      type: String,
      enum: ["active", "won", "lost"],
      default: "active",
    },

    pointsAwarded: {
      type: Boolean,
      default: false,
    },

    // Answers after this moment count as a loss
    expiresAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

gameSchema.index({ player: 1, status: 1 });

const Game = mongoose.model("Game", gameSchema);

export default Game;