import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Avatar from "./Avatar";
import { shareScoreToDiscord } from "../utils/shareScore";

const Profile = () => {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [shareError, setShareError] = useState("");
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const token = localStorage.getItem("token");

        if (!token) {
          setError("You are not logged in.");
          setLoading(false);
          return;
        }

        const response = await fetch("/.proxy/api/user/profile", {
          headers: { Authorization: `Bearer ${token}` },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to load profile");
        }

        setProfile(data);
        setLoading(false);
      } catch (err) {
        console.error("Profile fetch error:", err);
        setError(err.message || "Failed to load profile");
        setLoading(false);
      }
    };

    fetchProfile();
  }, []);

  const winRate =
    profile && profile.gamesPlayed > 0
      ? Math.round((profile.gamesWon / profile.gamesPlayed) * 100)
      : 0;

  const handleShare = async () => {
    try {
      setSharing(true);
      setShareError("");

      await shareScoreToDiscord({
        points: profile.totalScore,
        rank: profile.myRank,
        name: profile.globalName || profile.username,
      });
    } catch (err) {
      console.error("Share error:", err);
      setShareError("Couldn't share right now. Try again.");
    } finally {
      setSharing(false);
    }
  };

  if (loading) {
    return (
      <div className="screen bg-gradient-to-br from-indigo-950 via-purple-900 to-fuchsia-900 flex items-center justify-center">
        <p className="text-white/80 text-lg animate-pulse">Loading profile...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="screen bg-gradient-to-br from-indigo-950 via-purple-900 to-fuchsia-900 flex flex-col items-center justify-center gap-4">
        <p className="text-white text-lg text-center">{error}</p>
        <button
          onClick={() => navigate("/")}
          className="px-6 min-h-11 bg-white/10 border border-white/20 rounded-xl text-white hover:bg-white/20 transition"
        >
          ← Back to Home
        </button>
      </div>
    );
  }

  return (
    <div className="screen bg-gradient-to-br from-indigo-950 via-purple-900 to-fuchsia-900 flex items-center justify-center relative overflow-hidden">
      <div className="absolute top-0 left-0 w-72 h-72 bg-purple-500/20 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2"></div>
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl translate-x-1/3 translate-y-1/3"></div>

      <div className="relative z-10 w-full max-w-md short:max-w-3xl">
        <div className="backdrop-blur-xl bg-white/10 border border-white/20 rounded-3xl shadow-2xl p-4 sm:p-6">
          <button
            onClick={() => navigate("/")}
            className="text-purple-200 hover:text-white transition -ml-2 px-2 min-h-11 text-sm flex items-center gap-1"
          >
            ← Back
          </button>

          <div className="short:grid short:grid-cols-2 short:items-center short:gap-6">
          <div>
          <div className="flex flex-col items-center text-center mb-6 short:mb-3">
            <Avatar
                discordId={profile.discordId}
                avatar={profile.avatar}
                name={profile.globalName || profile.username}
                className="h-20 w-20 text-2xl shadow-lg mb-4 ring-2 ring-white/20 short:h-14 short:w-14 short:mb-2"
              />
            <p className="max-w-full break-words text-white font-bold text-xl">
              {profile.globalName || profile.username}
            </p>
            <p className="max-w-full break-words text-purple-200 text-sm">@{profile.username}</p>
          </div>

          <div className="bg-gradient-to-r from-indigo-500/30 to-purple-500/30 border border-white/20 rounded-2xl p-5 text-center mb-4 short:mb-0 short:p-3">
            <p className="text-purple-200 text-sm uppercase tracking-wide mb-1">
              Total Score
            </p>
            <p className="text-4xl sm:text-5xl short:text-4xl font-extrabold text-white">{profile.totalScore.toLocaleString()}</p>
          </div>

          </div>

          <div>
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="bg-white/10 rounded-2xl p-4 text-center border border-white/10">
              <p className="text-2xl font-bold text-white">{profile.gamesPlayed}</p>
              <p className="text-purple-200 text-xs mt-1">Games Played</p>
            </div>
            <div className="bg-white/10 rounded-2xl p-4 text-center border border-white/10">
              <p className="text-2xl font-bold text-white">{profile.gamesWon}</p>
              <p className="text-purple-200 text-xs mt-1">Games Won</p>
            </div>
          </div>

          <div className="bg-white/10 rounded-2xl p-4 border border-white/10 mb-4">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-purple-200">Win Rate</span>
              <span className="text-white font-semibold">{winRate}%</span>
            </div>
            <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-400 to-purple-400 rounded-full transition-all duration-500"
                style={{ width: `${winRate}%` }}
              ></div>
            </div>
          </div>

          <button
            onClick={handleShare}
            disabled={sharing}
            className="w-full py-3 rounded-2xl font-semibold text-white bg-gradient-to-r from-pink-500 to-purple-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {sharing ? "Sharing..." : "📤 Share my score"}
          </button>

          {shareError && (
            <p className="text-red-300 text-sm text-center mt-2">{shareError}</p>
          )}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;