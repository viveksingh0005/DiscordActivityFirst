import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useRoom } from "../context/RoomContext";
import { useTimeLeft } from "../hooks/useTimeLeft";
import Avatar from "./Avatar";
import TimeBar from "./TimeBar";

const LETTERS = "ABCDEFGHIJKLMNOP".split("");
const PRIMARY =
  "min-h-12 w-full rounded-lg bg-[#e32672] px-5 font-semibold text-white transition enabled:hover:brightness-110 enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-raised disabled:text-haze";
const SECONDARY =
  "min-h-12 w-full rounded-lg border border-line bg-raised px-5 font-semibold text-paper transition enabled:hover:border-haze enabled:active:scale-[0.98]";

const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

// A running total: no plus sign, so it can't be mistaken for points just won
const total = (n) => (n < 0 ? signed(n) : n);

const Panel = ({ children }) => (
  <div className="screen dotted flex items-center justify-center">
    <div className="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-line bg-panel p-4 sm:p-6">
      {children}
    </div>
  </div>
);

const PersonRow = ({ person, isMe, detail, lead, value }) => (
  <li
    className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${
      isMe ? "border-hot bg-raised" : "border-line bg-ink/40"
    }`}
  >
    {lead}
    <Avatar
      discordId={person.id}
      avatar={person.avatar}
      name={person.name}
      className="h-9 w-9 text-sm"
    />
    <div className="min-w-0 flex-1 text-left">
      <p className="truncate font-medium text-paper">
        {person.name}
        {isMe && <span className="text-haze"> (you)</span>}
      </p>
      {detail && <p className="text-xs text-haze">{detail}</p>}
    </div>
    {value !== undefined && (
      <span className="shrink-0 font-mono font-bold text-paper tabular-nums">{value}</span>
    )}
  </li>
);

const Multiplayer = () => {
  const navigate = useNavigate();
  const { state, connected, error, ask } = useRoom();
  const left = useTimeLeft(state?.endsAt);
  const seconds = Math.ceil(left / 1000);

  // "entering" until the server has seated us, then "in"
  const [entry, setEntry] = useState("entering");
  const [seatError, setSeatError] = useState("");
  const [hasPlayed, setHasPlayed] = useState(false);

  // Take a seat on opening the screen, and again after every reconnect
  useEffect(() => {
    if (!connected) return;
    let current = true;

    ask("join", { resume: hasPlayed }).then((reply) => {
      if (!current) return;
      if (reply?.error) {
        setSeatError(
          reply.error === "full"
            ? "The room is full. Try again when someone leaves."
            : "Could not join the game."
        );
      } else {
        setSeatError("");
        setHasPlayed(true);
        setEntry("in");
      }
    });

    return () => {
      current = false;
      setEntry("entering");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, ask]);

  // The final screen ran out without pressing Continue
  const status = state?.me.status;
  useEffect(() => {
    if (entry === "in" && status === "none") navigate("/");
  }, [entry, status, navigate]);

  const goHome = useCallback(async () => {
    if (connected) await ask("leave");
    navigate("/");
  }, [connected, ask, navigate]);

  if (seatError && status !== "playing" && status !== "queued") {
    return (
      <Panel>
        <h1 className="text-center font-display text-2xl font-bold text-paper">Can't join yet</h1>
        <p className="text-center text-haze">{seatError}</p>
        <button onClick={() => navigate("/")} className={PRIMARY}>Back to home</button>
      </Panel>
    );
  }

  if (!state || status === "none") {
    return (
      <Panel>
        <div className="flex flex-col items-center gap-4 py-6 text-center text-haze">
          <div className="h-7 w-7 animate-spin rounded-full border-[3px] border-line border-t-hot" />
          <p role="status">{error || (hasPlayed ? "Reconnecting..." : "Joining the game...")}</p>
        </div>
        <button onClick={() => navigate("/")} className={SECONDARY}>Back to home</button>
      </Panel>
    );
  }

  const { phase, round, totalRounds, rules, players, queue, me } = state;

  // =========================
  // FINAL SCORE
  // =========================
  if (phase === "final" && me.inSession) {
    const winners = players.filter((p) => p.rank === 1 && p.score > 0);
    const ready = status === "queued";

    return (
      <Panel>
        <div className="text-center">
          <div className="text-4xl short:hidden" aria-hidden="true">🏆</div>
          <h1 className="font-display text-2xl font-bold break-words text-paper">
            {winners.length === 0
              ? "No winner this time"
              : winners.some((p) => p.id === me.id)
                ? winners.length > 1 ? "You tied for first!" : "You win!"
                : winners.length > 1
                  ? `${winners.map((p) => p.name).join(" and ")} tied!`
                  : `${winners[0].name} wins!`}
          </h1>
        </div>

        <ul className="flex flex-col gap-2">
          {players.map((p) => (
            <PersonRow
              key={p.id}
              person={p}
              isMe={p.id === me.id}
              lead={<b className="w-5 shrink-0 text-center font-mono text-paper">{p.rank ?? "–"}</b>}
              detail={
                (p.active ? `${p.correct} correct` : "Left the game") +
                (p.joinedRound > 1 ? ` · joined in round ${p.joinedRound}` : "")
              }
              value={signed(p.score)}
            />
          ))}
        </ul>

        {/* Stays in view when the list of players is long: there are only 15 seconds to decide */}
        <div className="sticky bottom-0 -mb-2 flex flex-col gap-3 bg-panel pt-1 pb-2 tiny:static">
          <div className="rounded-xl border border-line bg-raised p-3 text-center">
            <p className="font-semibold text-paper">Play {totalRounds} more rounds?</p>
            <p className="mb-2 text-sm text-haze" role="status">
              {queue.length} {queue.length === 1 ? "player" : "players"} ready · {seconds}s left
            </p>
            <TimeBar left={left} total={state.msTotal} />
          </div>
          <div className="flex flex-col gap-3 min-[360px]:flex-row-reverse">
            <button onClick={() => ask("join")} disabled={ready} className={PRIMARY}>
              {ready ? "Ready ✓" : "Continue"}
            </button>
            <button onClick={goHome} className={SECONDARY}>Back to home</button>
          </div>
        </div>
      </Panel>
    );
  }

  // =========================
  // WAITING FOR PLAYERS OR FOR THE NEXT ROUND
  // =========================
  if (status === "queued") {
    const running = phase !== "waiting";
    const last = running && (phase === "final" || round >= totalRounds);
    // The answer time comes after the memorize time
    const wait = phase === "memorize" ? seconds + state.answerMs / 1000 : seconds;

    return (
      <Panel>
        <div className="text-center">
          <h1 className="font-display text-2xl font-bold text-paper">
            {running ? "You're in!" : "Waiting for players"}
          </h1>
          <p className="mt-1 text-haze" role="status">
            {!running
              ? "The game starts by itself when one more player joins."
              : last
                ? "This game is almost over. You play in the next one."
                : `You play from the next round, in ${wait}s.`}
          </p>
        </div>

        <ul className="flex flex-col gap-2">
          {running &&
            players
              .filter((p) => p.active)
              .map((p) => (
                <PersonRow key={p.id} person={p} detail="Playing" value={signed(p.score)} />
              ))}
          {queue
            .filter((q) => !running || !players.some((p) => p.active && p.id === q.id))
            .map((p) => (
              <PersonRow key={p.id} person={p} isMe={p.id === me.id} detail="Ready" />
            ))}
        </ul>

        <ul className="grid grid-cols-3 gap-2 text-center text-xs text-haze">
          {[
            [`+${rules.normal.points}`, `Rounds 1–${rules.bonusFromRound - 1}: find 1 of ${rules.normal.gridSize} numbers`],
            [`+${rules.bonus.points}`, `Rounds ${rules.bonusFromRound}–${totalRounds}: find 1 of ${rules.bonus.gridSize} numbers`],
            ["−1", "Wrong, no answer or quitting mid-round"],
          ].map(([big, small]) => (
            <li key={big} className="rounded-xl bg-raised p-2">
              <b className="block font-mono text-sm text-paper">{big}</b>
              {small}
            </li>
          ))}
        </ul>

        <button onClick={goHome} className={SECONDARY}>Back to home</button>
      </Panel>
    );
  }

  return <Round state={state} left={left} ask={ask} goHome={goHome} />;
};

// =========================
// ROUND
// =========================

// Only on screen while a session is being played, so its state (picked letter,
// quit dialog) can't carry over into the next session
const Round = ({ state, left, ask, goHome }) => {
  const [selection, setSelection] = useState({ round: 0, index: null, locked: false });
  const [pickError, setPickError] = useState("");
  const [quitOpen, setQuitOpen] = useState(false);

  const { phase, round, totalRounds, points, players, me, board, target, reveal } = state;
  const seconds = Math.ceil(left / 1000);
  const mine = players.find((p) => p.id === me.id);

  const inRound = phase === "memorize" || phase === "answer";
  // Between rounds the board still shows the result of the last one
  const gridSize = (!inRound && reveal?.gridSize) || state.gridSize;
  const columns = Math.sqrt(gridSize);
  const local =
    selection.round === round ? selection : { index: me.pick, locked: me.locked };
  const locked = me.locked || local.locked;
  const canPick = phase === "answer" && !locked && left > 0;

  const choose = async (index, lock) => {
    setPickError("");
    setSelection({ round, index, locked: lock });
    const reply = await ask("pick", { round, index, lock });
    if (reply?.error) {
      setPickError("Your answer didn't reach the server. Try again.");
      setSelection((prev) => (prev.round === round ? { ...prev, locked: false } : prev));
    }
  };

  const requestQuit = () => (inRound ? setQuitOpen(true) : goHome());

  const outcome = mine?.last
    ? {
        correct: "Correct!",
        wrong: "Wrong letter",
        none: "No answer",
      }[mine.last.kind]
    : null;

  const label = {
    countdown: outcome || "Get ready",
    paused: "Waiting for another player",
    memorize: "Memorize the numbers",
    answer: "Where was this number?",
  }[phase];

  const tile = (index) => {
    const even = (Math.floor(index / columns) + (index % columns)) % 2 === 0;
    let look = even ? "bg-[#4f46b8] text-white" : "bg-[#2d2456] text-paper";
    let content = "";

    if (phase === "memorize") {
      content = board?.[index];
    } else if (phase === "answer") {
      content = LETTERS[index];
      if (local.index === index) look = "bg-amber-400 text-ink ring-3 ring-amber-200";
    } else if (reveal) {
      content = LETTERS[index];
      if (index === reveal.correctIndex) {
        content = reveal.target;
        look = "bg-emerald-600 text-white ring-3 ring-emerald-300";
      } else if (index === reveal.pick) {
        look = "bg-rose-600 text-white";
      } else {
        look += " opacity-40";
      }
    }

    return (
      <button
        type="button"
        key={index}
        disabled={!canPick}
        aria-pressed={phase === "answer" ? local.index === index : undefined}
        aria-label={content === "" ? "Hidden" : undefined}
        onClick={() => choose(index, false)}
        className={`flex aspect-square items-center justify-center rounded-[18%] font-display text-[calc(36cqi/var(--columns))] font-bold transition-transform duration-150 enabled:hover:scale-[1.04] enabled:active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${look}`}
      >
        {content}
      </button>
    );
  };

  return (
    <div className="screen dotted flex items-center justify-center">
      <div className="play">
        <header className="play-head flex w-full max-w-md items-center justify-between gap-2 tiny:gap-1">
          <button
            onClick={requestQuit}
            aria-label="Quit game"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-lg text-xl text-haze transition hover:text-paper tiny:h-7 tiny:w-7"
          >
            ←
          </button>
          <h1 className="font-mono text-sm whitespace-nowrap text-haze tiny:text-xs">
            Round {round}/{totalRounds}
            <span className="tiny:hidden"> · +{points} pts</span>
          </h1>
          <span className="rounded-full border border-line bg-raised px-3 py-1 text-sm font-semibold whitespace-nowrap text-paper tabular-nums tiny:px-1.5 tiny:py-0 tiny:text-xs">
            {total(mine?.score ?? 0)} pts
          </span>
        </header>

        <div className="play-info flex w-full max-w-xs flex-col items-center gap-1 text-center">
          <p className="text-haze tiny:text-xs" role="status">
            {label}
            {mine?.last && phase === "countdown" && (
              <b className={mine.last.delta > 0 ? "text-emerald-400" : "text-rose-400"}>
                {" "}{signed(mine.last.delta)}
              </b>
            )}
          </p>
          <p className="font-mono text-[clamp(2.5rem,8dvh,4rem)] leading-tight font-bold text-paper tabular-nums tiny:text-2xl">
            {phase === "answer" ? target : seconds}
          </p>
          <div className="flex min-h-7 w-full items-center gap-3 tiny:hidden">
            <TimeBar left={left} total={state.msTotal} className="flex-1" />
            {phase === "answer" && (
              <span
                role="timer"
                className={`w-9 text-right font-mono text-lg font-bold tabular-nums ${seconds <= 3 ? "text-rose-400" : "text-paper"}`}
              >
                {seconds}s
              </span>
            )}
          </div>
        </div>

        <div className="play-board w-(--pattern-size)" style={{ containerType: "inline-size" }}>
          <div
            className="grid grid-cols-[repeat(var(--columns),minmax(0,1fr))] gap-[2cqi]"
            style={{ "--columns": columns }}
          >
            {Array.from({ length: gridSize }, (_, i) => tile(i))}
          </div>
        </div>

        <div className="play-actions flex w-full max-w-md flex-col items-center gap-3 sm:max-w-none short:max-w-md short:gap-1">
          {/* Always takes up its space, so nothing moves between phases */}
          <div className="flex min-h-12 w-full max-w-xs flex-col items-center justify-center tiny:min-h-8">
            {phase === "answer" && (
              <button
                onClick={() => choose(local.index, true)}
                disabled={!canPick || local.index === null}
                className={`${PRIMARY} tiny:min-h-8 tiny:text-sm`}
              >
                {locked ? "Answer locked ✓" : "Check Answer"}
              </button>
            )}
            {pickError && phase === "answer" && (
              <p role="alert" className="mt-1 text-sm text-rose-400">{pickError}</p>
            )}
          </div>

          <ul className="flex w-full flex-wrap justify-center gap-2 short:gap-y-1 tiny:hidden">
            {players
              .filter((p) => p.active)
              .map((p) => (
                <li key={p.id} className="flex w-[22%] min-w-0 flex-col sm:w-[11%] short:w-[22%] items-center text-center">
                  <Avatar
                    discordId={p.id}
                    avatar={p.avatar}
                    name={p.name}
                    className={`h-9 w-9 text-sm short:h-7 short:w-7 ${p.locked ? "ring-2 ring-emerald-400" : ""}`}
                  />
                  <span className={`mt-1 w-full truncate text-xs ${p.id === me.id ? "font-bold text-paper" : "text-haze"}`}>
                    {p.name}
                  </span>
                  <span className="font-mono text-xs text-paper tabular-nums">
                    {!inRound && p.last ? (
                      <b className={p.last.delta > 0 ? "text-emerald-400" : "text-rose-400"}>
                        {signed(p.last.delta)}
                      </b>
                    ) : p.locked ? (
                      "Locked"
                    ) : (
                      `${total(p.score)} pts`
                    )}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      </div>

      {quitOpen && (
        <div className="fixed inset-0 z-50 flex overflow-y-auto bg-black/60 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quit this game?"
            className="m-auto w-full max-w-sm rounded-2xl border border-line bg-panel p-5 text-center"
          >
            <h2 className="font-display text-xl font-bold text-paper">Quit this game?</h2>
            <p className="my-3 text-haze">
              {inRound
                ? "Quitting during a round costs 1 point. It's free during the 3, 2, 1 countdown."
                : "Quitting now is free."}
            </p>
            <div className="flex flex-col gap-3">
              <button autoFocus onClick={() => setQuitOpen(false)} className={PRIMARY}>Keep playing</button>
              <button onClick={goHome} className={SECONDARY}>
                {inRound ? "Quit (−1)" : "Quit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Multiplayer;
