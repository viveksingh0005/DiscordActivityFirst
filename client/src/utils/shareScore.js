import discordSdk, { getAccessToken } from "../discordSdk";

const drawScoreCard = ({ points, rank, name }) => {
  const canvas = document.createElement("canvas");
  canvas.width = 600;
  canvas.height = 315;
  const ctx = canvas.getContext("2d");

  const gradient = ctx.createLinearGradient(0, 0, 600, 315);
  gradient.addColorStop(0, "#3730a3");
  gradient.addColorStop(1, "#a21caf");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 600, 315);

  // The last argument shrinks long names to fit the card
  ctx.fillStyle = "#fff";
  ctx.font = "bold 28px sans-serif";
  ctx.fillText(`${name}'s Score`, 40, 70, 520);

  ctx.font = "bold 64px sans-serif";
  ctx.fillText(`${points} pts`, 40, 160, 520);

  ctx.font = "32px sans-serif";
  ctx.fillText(points > 0 ? `Rank #${rank}` : "Not ranked yet", 40, 210, 520);

  ctx.font = "20px sans-serif";
  ctx.fillStyle = "#e9d5ff";
  ctx.fillText("Alpha Memory — can you beat me?", 40, 270, 520);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
};

// Uploads a score card image to Discord and opens Discord's own share dialog
export const shareScoreToDiscord = async ({ points, rank, name }) => {
  const accessToken = getAccessToken();
  if (!accessToken) throw new Error("Not connected to Discord");

  const image = await drawScoreCard({ points, rank, name });
  const body = new FormData();
  body.append("file", new File([image], "score.png", { type: "image/png" }));

  const response = await fetch(
    `https://discord.com/api/applications/${import.meta.env.VITE_DISCORD_CLIENT_ID}/attachment`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body,
    }
  );
  if (!response.ok) throw new Error(`Attachment upload failed (${response.status})`);

  const { attachment } = await response.json();
  await discordSdk.commands.openShareMomentDialog({ mediaUrl: attachment.url });
};
