function deliveries(line) {
  if (line.legalBalls != null) return line.legalBalls;
  // Older scorecards express seven deliveries as 1.1 overs.
  const [overs, balls = 0] = String(line.overs).split(".").map(Number);
  return overs * 6 + balls;
}

export const isBowlingMetric = metric =>
  ["economy", "wickets", "maidens", "bestWickets", "dotBalls", "hauls"].includes(metric);

export function rankings(matches, metric, teamId = "", opponentId = "", inningsNumber = "", minimum = 0, minInnings = 0, result = "") {
  const bowling = isBowlingMetric(metric);
  const totals = new Map();
  for (const match of matches) {
    if (!["LIVE", "INNINGS_BREAK", "COMPLETED"].includes(match.status)) continue;
    for (const innings of match.innings || []) {
      if (inningsNumber && String(innings.number) !== inningsNumber) continue;
      const team = bowling ? innings.bowlingTeam : innings.battingTeam;
      if (!team || (teamId && String(team.id) !== teamId)) continue;
      const opponent = bowling ? innings.battingTeam : innings.bowlingTeam;
      if (opponentId && String(opponent?.id) !== opponentId) continue;
      const outcome = match.status !== "COMPLETED" ? null
        : !match.winner ? "Tied" : match.winner.id === team.id ? "Won" : "Lost";
      if (result && result !== outcome) continue;
      const card = bowling ? innings.bowlingCard : innings.battingCard;
      for (const line of card || []) {
        if (metric === "dotBalls" && line.dotBalls == null) continue;
        const id = team.id + "-" + line.playerId;
        const row = totals.get(id) || {
          id,
          team,
          playerId: line.playerId,
          name: line.player,
          value: 0,
          runs: 0,
          balls: 0,
          appearances: [],
        };
        let value = line[metric] ?? 0;
        if (metric === "boundaries") value = (line.fours || 0) + (line.sixes || 0);
        if (metric === "milestones") value = Number(line.runs >= 50);
        if (metric === "highest") value = line.runs;
        const boundaryRuns = 4 * (line.fours || 0) + 6 * (line.sixes || 0);
        if (metric === "boundaryRuns") value = boundaryRuns;
        if (metric === "nonBoundaryRuns") value = line.runs - boundaryRuns;
        if (metric === "hauls") value = Number(line.wickets >= 3);
        if (metric === "bestWickets") value = line.wickets ?? 0;
        row.value = metric === "highest" || metric === "bestWickets" ? Math.max(row.value, value) : row.value + value;
        row.runs += line.runs;
        row.balls += bowling ? deliveries(line) : line.balls;
        row.appearances.push({
          matchId: match.id,
          innings: innings.number,
          opponent,
          result: outcome,
          value,
          runs: line.runs,
          balls: bowling ? deliveries(line) : line.balls,
          wickets: line.wickets,
          howOut: line.howOut,
        });
        totals.set(id, row);
      }
    }
  }
  const byRate = metric === "economy" || metric === "strikeRate";
  if (byRate) {
    for (const row of totals.values()) {
      row.value = row.balls ? Number((row.runs * (bowling ? 6 : 100) / row.balls).toFixed(2)) : null;
    }
  }
  const rows = [...totals.values()]
    .filter((row) => (byRate ? row.value != null : row.value > 0) && row.balls >= minimum && row.appearances.length >= minInnings)
    .sort((a, b) => (metric === "economy" ? a.value - b.value : b.value - a.value) || a.name.localeCompare(b.name));
  rows.forEach((row, index) => {
    const previous = rows[index - 1];
    row.rank = previous?.value === row.value ? previous.rank : index + 1;
    if (bowling) {
      row.wickets = row.appearances.reduce((sum, a) => sum + (a.wickets || 0), 0);
      row.average = row.wickets ? (row.runs / row.wickets).toFixed(2) : "—";
      row.bowlingStrikeRate = row.wickets ? (row.balls / row.wickets).toFixed(2) : "—";
    }
    if (!bowling && row.appearances.every(a => a.howOut)) {
      row.outs = row.appearances.filter(a => a.howOut !== "not out").length;
      row.average = row.outs ? (row.runs / row.outs).toFixed(2) : "—";
    }
    row.rate = row.balls ? ((row.runs * (bowling ? 6 : 100)) / row.balls).toFixed(2) : "—";
  });
  return rows;
}
