import React from "react";

export default function OverProgress({ innings, overs, selectedBowler }) {
  const balls = innings.legalBalls;
  const wickets = innings.wicketLimit - innings.wickets;
  const remaining = overs * 6 - balls;
  const over = Math.floor(balls / 6) + 1;
  return (
    <div className="over-progress">
      <span>
        Over {over} of {overs}
      </span>
      <div aria-label={(balls % 6) + " legal balls in this over"} role="img">
        {Array.from({ length: 6 }, (_, index) => (
          <i key={index} data-bowled={index < balls % 6} />
        ))}
      </div>
      <span>
        {remaining} {remaining === 1 ? "ball" : "balls"} left
      </span>
      {Number.isInteger(wickets) && wickets > 0 && (
        <strong>{wickets === 1 ? "Last pair batting" : wickets + " wickets in hand"}</strong>
      )}
      {balls > 0 && balls % 6 === 0 && !innings.bowlerId && (
        <strong>{selectedBowler
          ? selectedBowler.name + " will bowl over " + over + "."
          : "Choose a different bowler for this over."}</strong>
      )}
    </div>
  );
}
