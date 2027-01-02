import { chaseSummary } from "./chase";

export function scorebook(match) {
  const lines = [
    "CricPulse · Match #" + match.id + " · " + match.status.replaceAll("_", " "),
    match.team1.name + " vs " + match.team2.name,
    match.venue || "Ground to be confirmed",
  ];
  if (match.cupName) lines.push(match.cupName);
  if (match.tossWinner) lines.push(match.tossWinner.name + " won the toss and chose to " +
    (match.tossDecision === "BAT" ? "bat" : "bowl") + " first.");
  for (const inn of match.innings) {
    if (inn.number === 2) {
      lines.push("", "Target " + (inn.target ?? match.innings[0].runs + 1));
      if (match.status === "INNINGS_BREAK") break;
    }
    lines.push("", "Innings " + inn.number + " · " + inn.battingTeam.name + " " +
      inn.runs + "/" + inn.wickets + " (" + inn.overs + " overs)", "Batting");
    for (const line of inn.battingCard) {
      lines.push(line.player + " · " + line.runs + " (" + line.balls + ") · " + line.howOut);
    }
    const extras = inn.extrasByType;
    const split = extras && inn.extras ? " · Wides " + (extras.WIDE || 0) + " · No-balls " + (extras.NO_BALL || 0)
      + " · Byes " + (extras.BYE || 0) + " · Leg byes " + (extras.LEG_BYE || 0) : "";
    lines.push("Extras " + inn.extras + split, "Bowling · Overs / Maidens / Runs / Wickets");
    for (const line of inn.bowlingCard) {
      lines.push(line.player + " · " + [line.overs, line.maidens, line.runs, line.wickets].join(" / "));
    }
    if (inn.overScores?.length) lines.push("Over summary · Runs / Wickets · Running score");
    let total = 0;
    let wickets = 0;
    for (const over of inn.overScores || []) {
      total += over.runs;
      wickets += over.wickets;
      const partial = over.legalBalls < 6 ? " (" + over.legalBalls + " of 6 balls)" : "";
      lines.push("Over " + over.number + partial + " · " + over.bowler + " · " + over.runs + "/" + over.wickets
        + " · " + total + "/" + wickets);
    }
    if (inn.partnerships?.length) lines.push("Partnerships · Runs (legal balls)");
    for (const stand of inn.partnerships || []) {
      const state = stand.broken ? "" : inn.completed ? " · Unbroken" : " · Batting";
      lines.push(stand.first + " & " + stand.second + " · " + stand.runs + " (" + stand.balls + ")" + state);
    }
    if (inn.fallOfWickets.length) lines.push("Fall of wickets");
    for (const w of inn.fallOfWickets) {
      lines.push(w.score + "/" + w.wicket + " · " + w.batter + " · " + w.overs + " overs");
    }
  }
  const chase = chaseSummary(match);
  if (match.status === "LIVE" && chase) lines.push("", chase);
  if (match.result) lines.push("", match.result);
  return lines.join("\n") + "\n";
}

export function downloadScorebook(match) {
  const link = document.createElement("a");
  const file = new Blob([scorebook(match)], { type: "text/plain;charset=utf-8" });
  link.href = URL.createObjectURL(file);
  link.download = "CricPulse-" + match.id + "-scorecard.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
