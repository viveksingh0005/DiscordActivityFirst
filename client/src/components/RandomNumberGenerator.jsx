import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

// Keep these in step with the limits in server/controllers/gameController.js
const MEMORIZE_SECONDS = 20;
const ANSWER_SECONDS = 30;

const RandomNumberGenerator = () => {
  // =========================
  // GAME STATE
  // =========================
  const navigate = useNavigate();
  const [numbers, setNumbers] = useState([]);
  const [letters, setLetters] = useState([]);

  const [timeLeft, setTimeLeft] = useState(MEMORIZE_SECONDS);
  // When this round's numbers appeared
  const [startedAt, setStartedAt] = useState(null);
  const [timeUp, setTimeUp] = useState(false);
  const [isHidden, setIsHidden] = useState(false);

  const [targetNumber, setTargetNumber] = useState(null);

  // Index of the selected letter
  const [selected, setSelected] = useState(null);

  const [gameResult, setGameResult] = useState(null);
  const [showOriginal, setShowOriginal] = useState(false);
  // Backend game ID
  const [gameId, setGameId] = useState(null);

  // Loading state
  const [loading, setLoading] = useState(true);

  // Answer submission state
  const [checkingAnswer, setCheckingAnswer] = useState(false);

  // Error state
  const [error, setError] = useState("");

  // Points received from backend
  const [points, setPoints] = useState(null);
  const [pointsEarned, setPointsEarned] = useState(0);

  const [leaveConfirm, setLeaveConfirm] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // React runs effects twice in development. Without this, the first game would
  // be started, abandoned and counted as a loss.
  const hasStarted = useRef(false);


  // =========================
  // START GAME (standalone function so restartGame can call it too)
  // =========================

  const startGame = async () => {
    try {
      setLoading(true);
      setError("");

      const token = localStorage.getItem("token");

      // Make sure user is logged in
      if (!token) {
        setError("You are not logged in.");
        setLoading(false);
        return;
      }

      const response = await fetch("/.proxy/api/game/start", {
        method: "POST",

        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to start game"
        );
      }

      // =========================
      // SAVE BACKEND GAME DATA
      // =========================

      setGameId(data.gameId);

      setStartedAt(Date.now());

      setNumbers(data.numbers);

      setTargetNumber(data.targetNumber);

      // A-P
      setLetters(
        "ABCDEFGHI".split("")
      );

      setLoading(false);

    } catch (error) {
      console.error(
        "Start game error:",
        error
      );

      setError(
        error.message ||
        "Failed to start game"
      );

      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasStarted.current) return;
    hasStarted.current = true;
    startGame();
  }, []);


  // =========================
  // COUNTDOWN TIMERS
  // =========================

  // Memorize phase, then answer phase. Both are measured from the start of the
  // round, like on the server, so the timer stays right even when the app was in
  // the background and the browser paused it.
  useEffect(() => {
    if (loading || !gameId || gameResult) return;

    const seconds = isHidden
      ? MEMORIZE_SECONDS + ANSWER_SECONDS
      : MEMORIZE_SECONDS;
    const endsAt = startedAt + seconds * 1000;

    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));

      if (remaining > 0) {
        setTimeLeft(remaining);
        return;
      }

      clearInterval(interval);

      if (isHidden) {
        setTimeLeft(0);
        setTimeUp(true);
      } else {
        setTimeLeft(ANSWER_SECONDS);
        setIsHidden(true);
      }
    }, 250);

    return () => clearInterval(interval);
  }, [loading, gameId, startedAt, isHidden, gameResult]);

  // =========================
  // SELECT LETTER
  // =========================

  const handleSelect = (index) => {

    // Don't allow selection before
    // numbers disappear
    if (!isHidden) return;

    // Don't allow selection after result
    if (gameResult) return;

    // Don't allow selection while checking or after the time is up
    if (checkingAnswer || timeUp) return;

    // Only one letter can be selected; tapping it again clears it
    setSelected((prev) => (prev === index ? null : index));
  };


  // =========================
  // CHECK ANSWER
  // =========================

  const checkAnswer = async () => {

    if (checkingAnswer || (selected === null && !timeUp)) {
      return;
    }

    if (!gameId) {
      console.error("Game ID missing");
      return;
    }

    try {

      setCheckingAnswer(true);
      setError("");

      const token = localStorage.getItem("token");

      if (!token) {
        setError("You are not logged in.");
        setCheckingAnswer(false);
        return;
      }

      // =========================
      // SEND ANSWER TO BACKEND
      // =========================

      const response = await fetch(
        "/.proxy/api/game/answer",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",

            Authorization:
              `Bearer ${token}`,
          },

          body: JSON.stringify({
            gameId: gameId,

            // null when the time ran out with nothing selected
            selectedIndex: selected,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
          "Failed to check answer"
        );
      }

      // The round is over, so there is nothing left to forfeit
      setLeaveConfirm(false);

      // =========================
      // WIN
      // =========================

      if (data.result === "win") {

        setGameResult("win");

        // Backend returns total points
        setPoints(data.points);
        setPointsEarned(data.pointsEarned);

      }

      // =========================
      // LOSE
      // =========================

      else {

        setGameResult("lose");

        // Still update total points
        if (
          data.points !== undefined
        ) {
          setPoints(data.points);
        }
      }

    } catch (error) {

      console.error(
        "Answer error:",
        error
      );

      setError(
        error.message ||
        "Failed to check answer"
      );

    } finally {

      setCheckingAnswer(false);
    }
  };


  // Time ran out: send whatever is selected
  useEffect(() => {
    if (timeUp) checkAnswer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeUp]);

  const isRoundOpen = Boolean(gameId) && !gameResult && !loading;

  const requestLeave = () => {
    if (leaving) return;

    if (isRoundOpen) {
      setLeaveConfirm(true);
      return;
    }

    navigate("/");
  };

  const confirmLeaveAsLoss = async () => {
    if (!gameId) {
      navigate("/");
      return;
    }

    try {
      setLeaving(true);
      setError("");

      const token = localStorage.getItem("token");

      if (!token) {
        setError("You are not logged in.");
        setLeaving(false);
        return;
      }

      const response = await fetch("/.proxy/api/game/forfeit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ gameId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to leave game");
      }

      navigate("/");
    } catch (leaveError) {
      console.error("Leave game error:", leaveError);
      setError(leaveError.message || "Failed to leave game");
      setLeaving(false);
    }
  };

  const restartGame = () => {
    setIsHidden(false);
    setTargetNumber(null);
    setSelected(null);
    setGameResult(null);
    setGameId(null);
    setPoints(null);
    setError("");
    setTimeLeft(MEMORIZE_SECONDS);
    setTimeUp(false);
    setNumbers([]);
    setLetters([]);
    setShowOriginal(false);
    startGame();
  };


  // =========================
  // LOADING SCREEN
  // =========================

  if (loading) {

    return (
      <div className="screen bg-gradient-to-br from-indigo-100 via-purple-50 to-pink-100 flex items-center justify-center">

        <div className="text-center">

          <div className="text-4xl mb-4">
            🧠
          </div>

          <div className="text-2xl font-bold text-indigo-600">
            Starting game...
          </div>

          <p className="text-gray-500 mt-2">
            Preparing your memory challenge
          </p>

        </div>

      </div>
    );
  }


  // =========================
  // ERROR SCREEN
  // =========================

  if (error && !gameId) {

    return (
      <div className="screen bg-gradient-to-br from-indigo-100 via-purple-50 to-pink-100 flex items-center justify-center">

        <div className="bg-white rounded-2xl shadow-xl p-6 sm:p-8 text-center w-full max-w-md">

          <div className="text-4xl mb-4">
            ❌
          </div>

          <h2 className="text-2xl font-bold text-red-600 mb-3">
            Unable to Start Game
          </h2>

          <p className="text-gray-600 mb-6">
            {error}
          </p>

          <div className="flex flex-col gap-3 min-[400px]:flex-row min-[400px]:justify-center">
          <button
            onClick={restartGame}
            className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 transition"
          >
            Try Again
          </button>

          <button
            onClick={() => navigate("/")}
            className="px-6 py-3 text-gray-600 rounded-xl font-semibold hover:bg-gray-100 transition"
          >
            Back to Home
          </button>
          </div>

        </div>

      </div>
    );
  }


  // =========================
  // MAIN GAME UI
  // =========================

  const instruction = isHidden
    ? "Select the letter where this number was"
    : "Memorize the numbers before they disappear!";

  return (
    <div className="screen bg-gradient-to-br from-indigo-100 via-purple-50 to-pink-100 flex items-center justify-center">
      <div className="play">
        <header className="play-head w-full text-center">
          <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center">
            <button
              onClick={requestLeave}
              aria-label="Back to Home"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-xl text-gray-600 transition hover:bg-white/60"
            >
              ←
            </button>
            <h1 className="bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-2xl font-bold text-transparent md:text-4xl short:text-2xl tiny:hidden">
              Alpha Memory
            </h1>
          </div>
          {!gameResult && (
            <p className="text-sm text-gray-600 sm:text-lg short:text-sm tiny:hidden">
              {instruction}
            </p>
          )}
        </header>

        <div className={`play-info flex flex-col items-center gap-2 text-center ${gameResult ? "tiny:hidden" : ""}`}>
          {error && !leaveConfirm && (
            <p className="rounded-xl border border-red-200 bg-red-100 px-4 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          {!isHidden ? (
            <div
              role="timer"
              className={`flex h-[clamp(4.5rem,14dvh,8rem)] w-[clamp(4.5rem,14dvh,8rem)] flex-col items-center justify-center rounded-full border-4 shadow-xl transition-colors duration-300 tiny:h-14 tiny:w-14 ${
                timeLeft <= 3
                  ? "border-red-400 bg-red-50 text-red-600"
                  : "border-indigo-400 bg-white text-indigo-600"
              }`}
            >
              <span className="text-3xl font-bold leading-none tabular-nums md:text-4xl short:text-3xl tiny:text-xl">
                {timeLeft}
              </span>
              <span className="text-xs font-medium text-gray-500 tiny:hidden">
                seconds
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center gap-3 font-medium text-gray-600 tiny:text-xs">
                <span>Target Number</span>
                {!gameResult && (
                  <span
                    role="timer"
                    className={`font-bold tabular-nums ${timeLeft <= 10 ? "text-red-600" : "text-indigo-600"}`}
                  >
                    ⏳ {timeLeft}s
                  </span>
                )}
              </div>
              <div className="rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 px-10 py-2 text-3xl font-bold text-white shadow-lg md:py-3 md:text-4xl short:py-1.5 short:text-3xl tiny:px-5 tiny:py-0.5 tiny:text-lg">
                {targetNumber}
              </div>
              {/* Always takes up its space, so the grid doesn't move while tapping */}
              <div
                aria-label="Selected letter"
                className="flex min-h-7 max-w-full flex-wrap items-center justify-center gap-1 text-sm text-gray-600 tiny:hidden"
              >
                {selected === null ? (
                  "No letter selected"
                ) : (
                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 font-semibold text-indigo-700">
                    {letters[selected]}
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        <div className="play-board rounded-3xl border border-white/50 bg-white/80 p-3 shadow-2xl backdrop-blur-sm sm:p-5 short:p-3">
          <div className="grid grid-cols-3 gap-3 md:gap-4 short:gap-3">
            {Array.from({ length: 9 }).map((_, index) => {
              const isEven = (Math.floor(index / 3) + (index % 3)) % 2 === 0;
              const isSelected = selected === index;

              let color = isEven
                ? "bg-gradient-to-br from-indigo-500 to-purple-600 text-white"
                : "border border-indigo-100 bg-gradient-to-br from-white to-gray-50 text-indigo-700";

              if (isHidden) {
                color = isEven
                  ? "bg-gradient-to-br from-emerald-600 to-teal-700 text-white"
                  : "border border-teal-200 bg-gradient-to-br from-white to-gray-50 text-teal-700";
              }

              if (isHidden && isSelected) {
                color =
                  "scale-105 bg-gradient-to-br from-yellow-400 to-orange-400 text-gray-900 ring-4 ring-yellow-300";
              }

              return (
                <button
                  type="button"
                  key={index}
                  disabled={!isHidden || Boolean(gameResult) || timeUp}
                  aria-pressed={isSelected}
                  onClick={() => handleSelect(index)}
                  className={`flex h-(--tile) w-(--tile) items-center justify-center rounded-2xl text-[calc(var(--tile)*0.4)] font-bold shadow-md transition-transform duration-200 enabled:hover:scale-105 enabled:active:scale-95 tiny:rounded-lg ${color}`}
                >
                  {isHidden && !showOriginal ? letters[index] : numbers[index]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Holds the button's place during the memorize phase too */}
        <div className="play-actions flex min-h-12 w-full flex-col items-center justify-center text-center tiny:min-h-0">
          {isHidden && !gameResult && (
            <button
              onClick={checkAnswer}
              disabled={(selected === null && !timeUp) || checkingAnswer}
              className="min-h-12 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-8 text-lg font-semibold text-white shadow-lg transition enabled:hover:from-indigo-700 enabled:hover:to-purple-700 enabled:active:scale-95 disabled:cursor-not-allowed disabled:from-gray-400 disabled:to-gray-400 tiny:min-h-8 tiny:px-3 tiny:text-sm"
            >
              {checkingAnswer ? "Checking..." : "Check Answer"}
            </button>
          )}

          {gameResult && (
            <>
              <p
                className={`text-2xl font-bold md:text-3xl short:text-2xl tiny:text-base ${gameResult === "win" ? "text-green-700" : "text-red-600"}`}
              >
                {gameResult === "win"
                  ? "🎉 You Win!"
                  : timeUp
                    ? "⏰ Time's up, you lose"
                    : "❌ You Lose"}
              </p>
              <p className="mb-3 text-gray-600 tiny:mb-1 tiny:text-xs">
                {gameResult === "win" && (
                  <span className="font-semibold text-indigo-600">+{pointsEarned} Points</span>
                )}
                {gameResult === "win" && points !== null && " · "}
                {points !== null && `Total Points: ${points.toLocaleString()}`}
              </p>
              <div className="flex w-full max-w-sm justify-center gap-2 tiny:text-xs">
                <button
                  onClick={() => setShowOriginal((prev) => !prev)}
                  className="min-h-11 flex-1 rounded-lg border border-indigo-300 bg-white px-2 font-medium text-indigo-600 transition hover:bg-indigo-50 tiny:hidden"
                >
                  {showOriginal ? "🙈 Hide Numbers" : "👀 See Numbers"}
                </button>
                <button
                  onClick={restartGame}
                  className="min-h-11 flex-1 rounded-lg bg-indigo-600 px-2 font-medium text-white transition hover:bg-indigo-700 tiny:min-h-8"
                >
                  Play Again
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {leaveConfirm && (
        <div className="fixed inset-0 z-50 flex overflow-y-auto bg-black/40 p-4">
          <div role="dialog" aria-modal="true" aria-label="Leave this game?" className="m-auto w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl">
            <h2 className="mb-2 text-xl font-bold text-gray-800">
              Leave this game?
            </h2>
            <p className="mb-6 text-gray-600">
              You have not submitted an answer yet. Leaving now will be counted
              as a loss.
            </p>
            {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
            <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => setLeaveConfirm(false)}
                disabled={leaving}
                className="rounded-xl border border-gray-200 px-5 min-h-11 font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Stay and play
              </button>
              <button
                type="button"
                onClick={confirmLeaveAsLoss}
                disabled={leaving}
                className="rounded-xl bg-red-600 px-5 min-h-11 font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {leaving ? "Leaving..." : "Leave as loss"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RandomNumberGenerator;