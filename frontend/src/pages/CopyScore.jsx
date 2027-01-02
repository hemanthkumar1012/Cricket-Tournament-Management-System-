import React, { useState } from "react";
import { source } from "../lib/source";
import { chaseSummary } from "../matchday/chase";

export default function CopyScore({ match }) {
  const [copied, setCopied] = useState(null);
  const current = match.innings.find(inn => inn.number === match.currentInnings);
  const last = current?.fallOfWickets?.at(-1);
  const bowler = current?.bowlingCard.find(line => line.playerId === current.bowlerId);
  const score = [
    (source.practice ? "Local match · " : "") + match.team1.name + " vs " + match.team2.name,
    [match.cupName, "Match #" + match.id, match.status !== "SCHEDULED" && match.venue].filter(Boolean).join(" · "),
    match.status === "SCHEDULED" && [
      match.venue || "Ground to be confirmed",
      match.scheduledAt ? new Date(match.scheduledAt).toLocaleString("en-IN", {
        dateStyle: "medium", timeStyle: "short",
      }) : "Time to be confirmed",
      match.oversPerInnings + (match.oversPerInnings === 1 ? " over" : " overs") + " per innings",
    ].join(" · "),
    match.tossWinner && match.tossWinner.name + " won the toss and chose to "
      + (match.tossDecision === "BAT" ? "bat" : "bowl") + " first.",
    ...match.innings.filter(inn => match.status !== "INNINGS_BREAK" || inn.number === 1)
      .map(inn => inn.battingTeam.name + " " + inn.runs + "/" + inn.wickets + " (" + inn.overs + " overs)"),
    match.status === "LIVE" && match.currentInnings === 2 && "Target " + (match.innings[0].runs + 1),
    match.status === "INNINGS_BREAK" ? "Target " + (match.innings[0].runs + 1) : match.result || chaseSummary(match),
    match.status === "LIVE" && last && "Last wicket · " + last.batter + " at " + last.score + "/" + last.wicket,
    match.status === "LIVE" && (current?.partnershipBalls > 0 || current?.partnershipRuns > 0) &&
      "Stand · " + current.partnershipRuns + " off " + current.partnershipBalls + (current.partnershipBalls === 1 ? " ball" : " balls"),
    match.status === "LIVE" && current?.partnerships?.at(-1)?.broken &&
      "Last stand · " + current.partnerships.at(-1).runs + " off " + current.partnerships.at(-1).balls,
    match.status === "LIVE" && current?.battingCard
      ?.filter(line => line.howOut === "not out")
      .map(line => line.player + (line.onStrike ? "*" : "") + " " + line.runs + " (" + line.balls + ")")
      .join(", "),
    match.status === "LIVE" && bowler &&
      "Bowling · " + bowler.player + " " + bowler.wickets + "/" + bowler.runs + " (" + bowler.overs + " overs)",
    !source.practice && location.origin + "/matches/" + match.id,
  ].filter(Boolean).join("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(score);
      setCopied({ score, success: true });
    } catch {
      setCopied({ score, success: false });
    }
  }

  return <>
    <button className="button button-soft" onClick={copy}>{match.status === "SCHEDULED" ? "Copy fixture" : "Copy match score"}</button>
    <span role="status">{copied && (copied.score !== score
      ? "The score has changed. Copy the latest update."
      : copied.success ? "Copied." : "Select the details below and copy them.")}</span>
    {copied?.score === score && !copied.success &&
      <textarea autoFocus readOnly aria-label="Match score" rows={5} onFocus={e => e.target.select()} value={score} />}
  </>;
}
