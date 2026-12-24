import { useNavigate } from "react-router-dom";
import { useRoom } from "../context/RoomContext";
import { useTimeLeft } from "../hooks/useTimeLeft";
import Avatar from "./Avatar";
import TimeBar from "./TimeBar";

const MAX_FACES = 4;

const names = (people) => {
  const shown = people.slice(0, 3).map((p) => p.name);
  const more = people.length - shown.length;
  return more > 0 ? `${shown.join(", ")} +${more}` : shown.join(", ");
};

const Faces = ({ people, size }) => (
  <div className="flex shrink-0">
    {people.slice(0, MAX_FACES).map((p, i) => (
      <Avatar
        key={p.id}
        discordId={p.id}
        avatar={p.avatar}
        name={p.name}
        className={`${size} border-2 border-panel ${i ? "-ml-3" : ""}`}
      />
    ))}
  </div>
);

// Home page: who in this channel is playing right now
const LiveNow = () => {
  const navigate = useNavigate();
  const { state } = useRoom();
  const left = useTimeLeft(state?.endsAt);

  if (!state) return null;

  const { phase, round, totalRounds, multiplayer, solo, minPlayers, maxPlayers } = state;
  const live = multiplayer.length > 0;

  const playing = !["waiting", "final"].includes(phase);
  const full = multiplayer.length >= maxPlayers;
  const lastRound = playing && round >= totalRounds;

  const detail = playing
    ? `${multiplayer.length} ${multiplayer.length === 1 ? "player is" : "players are"} playing`
    : phase === "final"
      ? "Picking up for another game"
      : `Waiting for ${Math.max(1, minPlayers - multiplayer.length)} more to start`;

  const action = full
    ? "Room full"
    : !playing
      ? "Join game"
      : lastRound && phase !== "countdown"
        ? "Join next game"
        : "Join next round";

  return (
    <div className="home-live mb-4 flex w-full flex-col gap-3 short:mb-3 short:gap-2 tiny:hidden">
      {live ? (
        <section
          aria-label="Live multiplayer"
          className="rounded-2xl border-[1.5px] border-hot bg-gradient-to-br from-[#3a1a4d] to-panel to-65% p-4 short:grid short:grid-cols-[minmax(0,1fr)_auto] short:items-center short:gap-x-3 short:p-3"
        >
          <div className="flex items-center justify-between gap-2 short:col-span-2">
            <h2 className="flex items-center gap-2.5 font-display text-xs font-bold tracking-wide text-paper">
              <span className="relative ml-1 flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 motion-safe:animate-ping" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
              </span>
              LIVE MULTIPLAYER
            </h2>
            {playing && (
              <span className="shrink-0 font-mono text-xs text-haze">
                Round {round}/{totalRounds}
              </span>
            )}
          </div>

          <div className="mt-3 flex min-w-0 items-center gap-3 short:mt-2">
            <Faces people={multiplayer} size="h-11 w-11 short:h-8 short:w-8" />
            <div className="min-w-0 text-left">
              <p className="line-clamp-2 text-sm font-semibold break-words text-paper">
                {names(multiplayer)}
              </p>
              <p className="text-xs text-haze">{detail}</p>
            </div>
          </div>

          {(phase === "memorize" || phase === "answer") && (
            <div className="mt-3 flex items-center gap-3 text-xs text-haze short:order-last short:col-span-2 short:mt-2">
              <span className="shrink-0">
                {phase === "memorize" ? "Memorizing" : "Answering"}
              </span>
              <TimeBar left={left} total={state.msTotal} className="flex-1" />
              <span className="w-7 text-right font-mono text-paper tabular-nums">
                {Math.ceil(left / 1000)}s
              </span>
            </div>
          )}

          <button
            onClick={() => navigate("/multiplayer")}
            disabled={full}
            className="mt-3 min-h-11 w-full rounded-lg short:mt-2 short:w-auto short:text-sm bg-[#e32672] px-4 font-semibold text-white transition enabled:hover:brightness-110 enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-raised disabled:text-haze"
          >
            {action}
          </button>
        </section>
      ) : (
        <button
          onClick={() => navigate("/multiplayer")}
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border-[1.5px] border-hot bg-gradient-to-br from-[#3a1a4d] to-panel to-65% px-4 py-3 text-left transition hover:brightness-110 active:scale-[0.98] short:py-1.5"
        >
          <span>
            <span className="block text-sm font-semibold text-paper">Start a multiplayer game</span>
            <span className="block text-xs text-haze">
              Starts when {minPlayers} players join
            </span>
          </span>
          <span className="text-xl text-paper" aria-hidden="true">→</span>
        </button>
      )}

      {solo.length > 0 && (
        <section
          aria-label="Playing single player"
          className="flex items-center gap-3 rounded-2xl border border-line bg-raised px-4 py-3 short:py-1.5"
        >
          <Faces people={solo} size="h-9 w-9 text-sm" />
          <div className="min-w-0 text-left">
            <p className="line-clamp-2 text-sm font-semibold break-words text-paper">{names(solo)}</p>
            <p className="text-xs text-haze">Playing single player</p>
          </div>
        </section>
      )}
    </div>
  );
};

export default LiveNow;
