import React from "react";

export function dismissalScore(type, delivery, runs) {
  const extraType = delivery === "NO_BALL_EXTRAS" && type === "RUN_OUT" ? "NO_BALL" :
    type === "RUN_OUT" || (["STUMPED", "HIT_WICKET"].includes(type) && delivery === "WIDE") ? delivery : "NONE";
  const completed = type === "RUN_OUT" ? Number(runs) : 0;
  const penalty = Number(extraType === "WIDE" || extraType === "NO_BALL");
  const runsOffBat = extraType === "NONE" || delivery === "NO_BALL" ? completed : 0;
  return { extraType, runsOffBat, extraRuns: completed - runsOffBat + penalty };
}

export function incomingEnd(strikerOut, completed, endsOver) {
  const swap = (Number(completed) % 2 === 1) !== endsOver;
  return strikerOut !== swap ? "striker" : "non-striker";
}

export function validCompletedRuns(delivery, runs) {
  const minimum = ["BYE", "LEG_BYE"].includes(delivery) ? 1 : 0;
  return runs !== "" && Number.isInteger(Number(runs)) && Number(runs) >= minimum && Number(runs) <= 6;
}

export default function DismissalRuns({ type, delivery, runs, onDelivery, onRuns }) {
  const runOut = type === "RUN_OUT";
  if (!runOut && !["STUMPED", "HIT_WICKET"].includes(type)) return null;
  const { extraRuns, runsOffBat } = dismissalScore(type, delivery, runs);
  return (
    <>
      <label>
        Delivery
        <select aria-label="Delivery type for dismissal" value={delivery} onChange={(e) => onDelivery(e.target.value)}>
          <option value="NONE">Regular delivery</option>
          <option value="WIDE">Wide</option>
          {runOut && (
            <>
              <option value="NO_BALL">No-ball with bat runs</option>
              <option value="NO_BALL_EXTRAS">No-ball without bat runs</option>
              <option value="BYE">Bye</option>
              <option value="LEG_BYE">Leg bye</option>
            </>
          )}
        </select>
      </label>
      {runOut && (
        <label>
          Runs completed before the run-out
          <input
            type="number"
            aria-invalid={!validCompletedRuns(delivery, runs)}
            required
            min={["BYE", "LEG_BYE"].includes(delivery) ? 1 : 0}
            max="6"
            inputMode="numeric"
            value={runs}
            onChange={(e) => onRuns(e.target.value)}
          />
        </label>
      )}
      {(!runOut || validCompletedRuns(delivery, runs)) && <p aria-live="polite">
        Bat runs {runsOffBat} · Extras {extraRuns}. Any wide or no-ball penalty is included
        automatically.
      </p>}
    </>
  );
}
