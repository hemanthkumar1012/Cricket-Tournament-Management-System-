import React from "react";

function contribution(name, runs, balls) {
  return name + " " + runs + (balls == null ? "" : " (" + balls + ")");
}

export default function Partnerships({ innings, onDismissal }) {
  const stands = innings.partnerships;
  if (!stands?.length) return null;

  let total = 0;
  const scores = stands.map(stand => (total += stand.runs));
  const best = Math.max(...stands.map(stand => stand.runs));
  return (
    <section id="stands" tabIndex={-1} className="stands" aria-label="Batting partnerships">
      <header>
        <h3>Partnerships</h3>
        <span>Innings {innings.number}</span>
      </header>
      <ol>
        {stands.map(({ first, second, firstRuns, secondRuns, firstBalls, secondBalls, runs, balls, broken }, index) => (
          <li key={index}>
            <div className="stand-pair">
              <strong>{first} &amp; {second}</strong>
              {firstRuns != null && <span>{contribution(first, firstRuns, firstBalls)} · {contribution(second, secondRuns, secondBalls)} · Extras {runs - firstRuns - secondRuns}</span>}
              <span>
                {broken ? "Wicket " + (index + 1) : innings.completed ? "Unbroken" : "Batting"}
                {best > 0 && runs === best && stands.length > 1 && " · Highest stand"}
              </span>
              {broken && innings.fallOfWickets?.[index]?.overNumber && (
                <button className="button button-soft" onClick={() => onDismissal(innings.fallOfWickets[index])}>
                  How stand {index + 1} ended
                </button>
              )}
            </div>
            <div className="stand-meter" aria-hidden="true">
              <i style={{ width: best ? (runs / best) * 100 + "%" : "0%" }} />
            </div>
            <div className="stand-total">
              <strong>{runs} {runs === 1 ? "run" : "runs"}</strong>
              <span>Score {scores[index] - runs}/{index} to {scores[index]}/{broken ? index + 1 : index}</span>
              <span>{balls} {balls === 1 ? "ball" : "balls"}</span>
              {balls > 0 && <span>{(runs * 6 / balls).toFixed(2)} runs per over</span>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
