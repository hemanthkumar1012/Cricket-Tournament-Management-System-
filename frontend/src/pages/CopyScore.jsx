import React, { useState } from "react";
import { source } from "../lib/source";
import { chaseSummary } from "../matchday/chase";

export default function CopyScore({ match }) {
  const [status, setStatus] = useState("");
  const score = [
    (source.practice ? "Local match · " : "") + match.team1.name + " vs " + match.team2.name,
    ...match.innings.filter(inn => match.status !== "INNINGS_BREAK" || inn.number === 1)
      .map(inn => inn.battingTeam.name + " " + inn.runs + "/" + inn.wickets + " (" + inn.overs + " overs)"),
    match.status === "INNINGS_BREAK" ? "Target " + (match.innings[0].runs + 1) : match.result || chaseSummary(match),
    !source.practice && location.origin + "/matches/" + match.id,
  ].filter(Boolean).join("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(score);
      setStatus("Score copied.");
    } catch {
      setStatus("Select the score below and copy it.");
    }
  }

  return <>
    <button className="button button-soft" onClick={copy}>Copy match score</button>
    <span role="status">{status}</span>
    {status && status !== "Score copied." &&
      <textarea readOnly aria-label="Match score" rows={5} onFocus={e => e.target.select()} value={score} />}
  </>;
}
