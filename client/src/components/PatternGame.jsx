import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { socket } from "../socket/socket";
import { useRoom } from "../context/RoomContext";
import PatternGrid from "./PatternGrid";
import CountdownTimer from "./CountDownTimer";
import Avatar from "./Avatar";

const LEGEND = [
  ["bg-emerald-500", "Correct"],
  ["bg-amber-500", "Missed"],
  ["bg-rose-500", "Wrong"],
];

const PatternGame = () => {
  const navigate = useNavigate();
  const { players, game, myId } = useRoom();
  const { phase, roundNumber, pattern, phaseEndsAt, scores, leaderboard } = game;

  // The guess belongs to one round, so a new round starts empty by itself
  const [guess, setGuess] = useState({ round: 0, boxes: [], sent: false });
  const { boxes, sent } =
    guess.round === roundNumber ? guess : { boxes: [], sent: false };

  const isPlayer = players.some((p) => p.discordId === myId);

  const toggleBox = (index) => {
    setGuess({
      round: roundNumber,
      sent: false,
      boxes: boxes.includes(index)
        ? boxes.filter((i) => i !== index)
        : [...boxes, index],
    });
  };

  const handleSubmit = () => {
    socket.emit("submitGuess", { roundNumber, selectedIndexes: boxes });
    // The server keeps the first guess of a round, so lock it here too
    setGuess({ round: roundNumber, boxes, sent: true });
  };

  const avatarFor = (discordId) =>
    players.find((p) => p.discordId === discordId)?.avatar;

  const scoreRow = (row, lead, detail, value) => (
    <li
      key={row.discordId}
      className={`flex items-center gap-3 rounded-lg border px-3 py-2 tiny:py-1 ${
        row.discordId === myId ? "border-hot bg-raised" : "border-line bg-panel"
      }`}
    >
      {lead}
      <Avatar
        discordId={row.discordId}
        avatar={avatarFor(row.discordId)}
        name={row.username}
        className="h-8 w-8 text-sm short:hidden"
      />
      <div className="min-w-0 flex-1 text-left">
        <p className="truncate text-sm font-medium text-paper">{row.username}</p>
        {detail && <p className="text-xs text-haze">{detail}</p>}
      </div>
      <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-paper">
        {value}
      </span>
    </li>
  );

  // =========================
  // FINAL LEADERBOARD
  // =========================
  if (phase === "ended") {
    const rankOf = (total) => 1 + leaderboard.filter((r) => r.total > total).length;
    const medals = { 1: "🥇", 2: "🥈", 3: "🥉" };

    return (
      <div className="screen dotted flex items-center justify-center">
        <div className="flex w-full max-w-md flex-col gap-5 rounded-2xl border border-line bg-panel p-4 sm:p-6 md:max-w-lg">
          <h1 className="text-center font-display text-2xl font-bold text-paper">
            🏆 Final scores
          </h1>
          <ul className="flex flex-col gap-2">
            {leaderboard.map((row) => {
              const rank = rankOf(row.total);
              return scoreRow(
                row,
                <span className="w-7 shrink-0 text-center text-lg font-bold text-paper">
                  {medals[rank] || rank}
                </span>,
                null,
                `${row.total} pts`
              );
            })}
          </ul>
          <div className="flex flex-col gap-3 min-[360px]:flex-row">
            <button
              onClick={() => navigate("/")}
              className="min-h-12 flex-1 rounded-lg border border-line bg-raised px-4 font-semibold text-paper transition active:scale-[0.98]"
            >
              Home
            </button>
            <button
              onClick={() => navigate("/lobby")}
              className="min-h-12 flex-1 rounded-lg bg-hot px-4 font-semibold text-white transition active:scale-[0.98]"
            >
              Back to lobby
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================
  // ROUND
  // =========================
  const instruction = {
    waiting: "Waiting for the next round...",
    showing: `Memorize the ${pattern.length} glowing boxes`,
    guessing: isPlayer
      ? `Find all ${pattern.length} boxes. Only a perfect answer scores.`
      : "You are watching. Players are choosing their boxes.",
    result: isPlayer && !sent ? "You didn't submit in time" : "Round over",
  }[phase];

  const canPick = phase === "guessing" && isPlayer && !sent;
  // An answer that was never sent did not count, so don't mark it as correct
  const shownBoxes = phase === "result" && !sent ? [] : boxes;

  return (
    <div className="screen dotted flex items-center justify-center">
      <div className="play">
        <header className="play-head grid w-full grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center">
          <button
            onClick={() => navigate("/lobby")}
            aria-label="Back to lobby"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-xl text-haze transition hover:text-paper"
          >
            ←
          </button>
          <h1 className="text-center font-display text-2xl font-bold text-paper whitespace-nowrap sm:text-3xl tiny:text-sm">
            {roundNumber ? `Round ${roundNumber}` : "Get ready"}
          </h1>
        </header>

        <div className="play-info flex flex-col items-center gap-2 text-center">
          <p className="min-h-6 text-sm text-haze sm:text-base tiny:hidden">{instruction}</p>
          {(phase === "showing" || phase === "guessing") && (
            <CountdownTimer endsAt={phaseEndsAt} />
          )}
          {phase === "result" && (
            <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-haze tiny:hidden">
              {LEGEND.map(([color, label]) => (
                <li key={label} className="flex items-center gap-1.5">
                  <span className={`h-3 w-3 rounded-sm ${color}`} />
                  {label}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="play-board w-(--pattern-size)">
          <PatternGrid
            phase={phase}
            highlightedIndexes={phase === "guessing" ? [] : pattern}
            selectedIndexes={shownBoxes}
            onSelect={toggleBox}
            disabled={!canPick}
          />
        </div>

        <div className="play-actions flex min-h-12 w-full max-w-md flex-col items-center gap-2">
          {phase === "guessing" && isPlayer && (
            <button
              onClick={handleSubmit}
              disabled={sent || boxes.length === 0}
              className="min-h-12 w-full max-w-xs rounded-lg bg-hot px-4 font-semibold text-white transition active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-raised disabled:text-haze disabled:active:scale-100 tiny:min-h-9 tiny:text-sm"
            >
              {sent
                ? "Answer sent ✓"
                : `Submit (${boxes.length}/${pattern.length})`}
            </button>
          )}

          {phase === "result" && (
            <ul className="flex w-full flex-col gap-1.5">
              {scores.map((row) =>
                scoreRow(
                  row,
                  null,
                  `${row.correctCount}/${pattern.length} correct · Total ${row.total}`,
                  `+${row.points} pts`
                )
              )}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

export default PatternGame;
