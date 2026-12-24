import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Avatar from "./Avatar";
import LiveNow from "./LiveNow";
import { useRoom } from "../context/RoomContext";

const Home = () => {
    const [user] = useState(() => JSON.parse(localStorage.getItem("user")));
    const navigate = useNavigate();
    const { state } = useRoom();

    // The live card has its own join button. It is hidden in picture-in-picture.
    const hasLiveCard = state?.multiplayer.length > 0;

    // Reopened the app in the middle of a multiplayer game: go straight back
    const stillPlaying = state?.me.status === "playing";
    useEffect(() => {
        if (stillPlaying) navigate("/multiplayer");
    }, [stillPlaying, navigate]);

    return (
        <div
            className="screen dotted flex items-center justify-center"
        >
            <div
                className="w-full flex flex-col items-center justify-center"
            >
                <div
                    className="home-card w-full rounded-2xl"
                    style={{
                        containerType: "inline-size",
                        backgroundColor: "#1C1638",
                        border: "1px solid #322A57",
                        padding: "clamp(1rem, 5vmin, 2.25rem)",
                    }}
                >
                    {/* Brand mark — reuses the same tile colors as the app icon */}
                    <div
                        className="home-brand grid grid-cols-2 mb-4"
                        style={{ gap: "clamp(6px, 3cqi, 10px)" }}
                        aria-hidden="true"
                    >
                        {[
                            { n: 7, bg: "#6366F1" },
                            { n: 14, bg: "#A855F7" },
                            { n: 9, bg: "#818CF8" },
                            { n: 3, bg: "#EC4899" },
                        ].map((t) => (
                            <div
                                key={t.n}
                                className="flex items-center justify-center rounded-md font-bold text-white"
                                style={{
                                    backgroundColor: t.bg,
                                    width: "clamp(24px, 11cqi, 36px)",
                                    height: "clamp(24px, 11cqi, 36px)",
                                    fontFamily: "var(--font-mono)",
                                    fontSize: "clamp(0.6rem, 4cqi, 0.8rem)",
                                }}
                            >
                                {t.n}
                            </div>
                        ))}
                    </div>

                    {/* Wordmark */}
                    <h1
                        className="text-center font-bold leading-none mb-5 tiny:mb-2"
                        style={{
                            color: "#F4F2FF",
                            fontFamily: "var(--font-display)",
                            fontSize: "clamp(1.1rem, 11cqi, 2.35rem)",
                            letterSpacing: "-0.01em",
                        }}
                    >
                        Alpha Memory
                    </h1>


                    {/* User row — inline, no boxed card */}
                    {user && (
                        <div className="flex items-center gap-3 mb-6 w-full justify-center tiny:mb-0">
                            <Avatar
                                discordId={user.discordId}
                                avatar={user.avatar}
                                name={user.globalName || user.username}
                                className="h-11 w-11 border-2 border-line"
                            />
                            <p
                                className="font-semibold truncate"
                                style={{
                                    color: "#F4F2FF",
                                    fontSize: "clamp(0.85rem, 3.2vw, 1rem)",
                                    maxWidth: "220px",
                                }}
                            >
                                {user.globalName || user.username}
                            </p>
                        </div>
                    )}

                    <div className="home-actions w-full">
                    <LiveNow />

                    {/* Actions — tactile pressed-tile buttons */}
                    <div className="grid w-full grid-cols-2 gap-3 tiny:grid-cols-1">
                        <button
                            onClick={() => navigate("/game")}
                            className={`w-full rounded-lg font-semibold text-white ${hasLiveCard ? "col-span-2 tiny:col-span-1" : ""} transition-transform motion-safe:active:translate-x-[3px] motion-safe:active:translate-y-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2`}
                            style={{
                                backgroundColor: "#FF3E88",
                                padding: "clamp(0.75rem, 3.5vw, 1rem)",
                                fontSize: "clamp(0.95rem, 3.5vw, 1.05rem)",
                                boxShadow: "4px 4px 0 0 rgba(8,5,20,0.55)",
                            }}
                        >
                            Single Player
                        </button>
                        <button  onClick={() => navigate("/multiplayer")}
                            className={`${hasLiveCard ? "hidden tiny:block" : ""} w-full rounded-lg font-semibold transition-transform motion-safe:active:translate-x-[3px] motion-safe:active:translate-y-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2`}
                            style={{
                                backgroundColor: "#241D45",
                                color: "#F4F2FF",
                                border: "1px solid #322A57",
                                padding: "clamp(0.75rem, 3.5vw, 1rem)",
                                fontSize: "clamp(0.95rem, 3.5vw, 1.05rem)",
                                boxShadow: "4px 4px 0 0 rgba(8,5,20,0.4)",
                            }}  >
                            Multiplayer
                        </button>

                        <button
                            onClick={() => navigate("/profile")}
                            className="w-full rounded-lg font-semibold transition-transform motion-safe:active:translate-x-[3px] motion-safe:active:translate-y-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                            style={{
                                backgroundColor: "#241D45",
                                color: "#F4F2FF",
                                border: "1px solid #322A57",
                                padding: "clamp(0.75rem, 3.5vw, 1rem)",
                                fontSize: "clamp(0.95rem, 3.5vw, 1.05rem)",
                                boxShadow: "4px 4px 0 0 rgba(8,5,20,0.4)",
                            }}
                        >
                            Profile
                        </button>

                        <button
                            onClick={() => navigate("/leaderboard")}
                            className="w-full rounded-lg font-semibold transition-transform motion-safe:active:translate-x-[3px] motion-safe:active:translate-y-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                            style={{
                                backgroundColor: "#241D45",
                                color: "#FFB238",
                                border: "1px solid #3D3260",
                                padding: "clamp(0.75rem, 3.5vw, 1rem)",
                                fontSize: "clamp(0.95rem, 3.5vw, 1.05rem)",
                                boxShadow: "4px 4px 0 0 rgba(8,5,20,0.4)",
                            }}
                        >
                            Leaderboard
                        </button>
                    </div>

                    </div>

                    {/* Footer */}
                    <div
                        className="w-full mt-6 pt-4 text-center short:mt-0 tiny:hidden [@media(max-height:780px)]:hidden"
                        style={{ borderTop: "1px solid #241D45" }}
                    >
                        <p style={{ color: "#8F84BF", fontSize: "0.7rem" }}>
                            © 2026 Alpha Memory
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Home;