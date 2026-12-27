import React from "react";

export default function RunBreakdown({ innings }) {
  if (!innings.runs) return null;
  const card = innings.battingCard || [];
  const fours = card.reduce((sum, line) => sum + line.fours * 4, 0);
  const sixes = card.reduce((sum, line) => sum + line.sixes * 6, 0);
  const parts = [
    ["Fours", fours],
    ["Sixes", sixes],
    ["Other bat runs", innings.runs - fours - sixes - innings.extras],
    ["Extras", innings.extras],
  ];
  return (
    <section className="run-split" aria-label="Runs by source">
      <h3>Where the runs came from</h3>
      <p>{fours + sixes} of {innings.runs} from boundaries · {Math.round(100 * (fours + sixes) / innings.runs)}%</p>
      <div aria-hidden="true">
        {parts.map(([name, runs]) => (
          <i key={name} style={{ width: (100 * runs) / innings.runs + "%" }} />
        ))}
      </div>
      <ul>
        {parts.map(([name, runs]) => (
          <li key={name}>
            {name} <strong>{runs}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}
