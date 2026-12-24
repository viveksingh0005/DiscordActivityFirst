import { useState } from "react";

// Discord avatar that falls back to the player's initial when there is no
// picture or it fails to load
const Avatar = ({ discordId, avatar, name, className = "" }) => {
  const src = avatar
    ? `https://cdn.discordapp.com/avatars/${discordId}/${avatar}.png?size=128`
    : null;
  const [failedSrc, setFailedSrc] = useState(null);

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-indigo-400 to-purple-500 font-bold text-white ${className}`}
      aria-hidden="true"
    >
      {src && src !== failedSrc ? (
        <img
          src={src}
          alt=""
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-cover"
        />
      ) : (
        // Spread, because an emoji is longer than one character
        [...(name || "U")][0].toUpperCase()
      )}
    </div>
  );
};

export default Avatar;
