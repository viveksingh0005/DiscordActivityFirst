import { Routes, Route } from "react-router-dom";
import RandomNumberGenerator from "./components/RandomNumberGenerator";
import Home from "./components/Home";
import { useEffect, useState, useRef } from "react";
import { initializeDiscord } from "./discordSdk";
import Profile from "./components/Profile";
import Leaderboard from "./components/Leaderboard";
import Multiplayer from "./components/Multiplayer";
import { RoomProvider } from "./context/RoomContext";

console.error("🔥🔥🔥 APP.JSX LOADED - BUILD CHECK 🔥🔥🔥");

function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [discordData, setDiscordData] = useState({ instanceId: null });
  const hasInitialized = useRef(false); // 👈 naya — duplicate call rokne ke liye

  useEffect(() => {
    if (hasInitialized.current) return; // 👈 naya — agar pehle hi chal chuka hai, dobara mat chalao
    hasInitialized.current = true;

    initializeDiscord()
      .then(({ instanceId }) => {
        setDiscordData({ instanceId });
        setAuthReady(true);
      })
      .catch((err) => {
        console.error("Discord init failed:", err);
        setAuthError(err.message || "Failed to connect to Discord");
      });
  }, []);

  if (authError) {
    return (
      <div className="screen dotted flex flex-col items-center justify-center gap-2 text-center">
        <h1 className="font-display text-2xl font-bold text-paper">Unable to connect</h1>
        <p className="max-w-md text-haze">{authError}</p>
        <p className="max-w-md text-sm text-haze">Close the activity and open it again.</p>
      </div>
    );
  }

  if (!authReady) {
    return (
      <div
        className="screen dotted flex items-center justify-center"
      >
        <div className="flex flex-col items-center">
          <div className="grid grid-cols-2 gap-2 mb-5" aria-hidden="true">
            {["#6366F1", "#A855F7", "#818CF8", "#EC4899"].map((bg, i) => (
              <div
                key={i}
                className="rounded-md motion-safe:animate-pulse"
                style={{
                  backgroundColor: bg,
                  width: "30px",
                  height: "30px",
                  animationDelay: `${i * 150}ms`,
                  animationDuration: "1.1s",
                }}
              />
            ))}
          </div>
          <p
            style={{
              color: "#A79BD1",
              fontFamily: "var(--font-mono)",
              fontSize: "0.8rem",
              letterSpacing: "0.02em",
            }}
          >
            Connecting to Discord
          </p>
        </div>
      </div>
    );
  }

  return (
    <RoomProvider instanceId={discordData.instanceId}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/game" element={<RandomNumberGenerator />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/multiplayer" element={<Multiplayer />} />
      </Routes>
    </RoomProvider>
  );
}

export default App;