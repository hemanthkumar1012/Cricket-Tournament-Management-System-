export function overSeries(overs, cumulative) {
  if (!cumulative) return overs;
  let runs = 0;
  let wickets = 0;
  return overs.map(over => {
    runs += over.runs;
    wickets += over.wickets;
    return { ...over, runs, wickets };
  });
}

export function compareOvers(first, chase) {
  const opening = overSeries(first || [], true);
  const reply = overSeries(chase || [], true);
  return reply.flatMap((score, index) => {
    const other = opening[index];
    if (score.legalBalls !== 6 || other?.legalBalls !== 6 || other.number !== score.number) return [];
    return [{ number: score.number, first: other, second: score, difference: score.runs - other.runs }];
  });
}

export function recentOvers(overs, span = 5) {
  const recent = overs.slice(-span);
  const runs = recent.reduce((total, over) => total + over.runs, 0);
  const wickets = recent.reduce((total, over) => total + over.wickets, 0);
  const balls = recent.reduce((total, over) => total + over.legalBalls, 0);
  const summary = { runs, wickets, balls, count: recent.length };
  if (recent.every(row => row.dots != null && row.boundaries != null && row.extras != null)) {
    summary.dots = recent.reduce((sum, row) => sum + row.dots, 0);
    summary.boundaries = recent.reduce((sum, row) => sum + row.boundaries, 0);
    summary.extras = recent.reduce((sum, row) => sum + row.extras, 0);
  }
  return summary;
}

// The over feed arrives newest first. Reconstruct totals before applying any player filters.
export function deliveryScores(events, end, over) {
  const scores = new Map();
  if (!end) return scores;
  if (over) {
    const runs = events.reduce((sum, ball) => sum + ball.runsOffBat + ball.extraRuns, 0);
    const wickets = events.filter(ball => ball.wicket).length;
    const legal = events.filter(ball => !["NO_BALL", "WIDE"].includes(ball.extraType)).length;
    const extras = events.reduce((sum, ball) => sum + ball.extraRuns, 0);
    if (over.extras != null && extras !== over.extras) return scores;
    if (runs !== over.runs || wickets !== over.wickets || legal !== over.legalBalls ||
        events.some(ball => ball.overNumber !== over.number)) return scores;
  }
  let { runs, wickets } = end;
  for (const event of events) {
    scores.set(event.sequence, { runs, wickets });
    runs -= event.runsOffBat + event.extraRuns;
    if (event.wicket) wickets--;
  }
  return scores;
}

export function overMilestones(overs) {
  const step = 50;
  const reached = [];
  let total = 0;
  for (const over of overs) {
    const before = total;
    total += over.runs;
    for (let mark = (Math.floor(before / step) + 1) * step; mark <= total; mark += step) {
      reached.push({ mark, number: over.number });
    }
  }
  return reached;
}

export function wicketComparison({ first, second }) {
  const difference = second.wickets - first.wickets;
  if (!difference) return "Both sides had lost the same number of wickets";
  const count = Math.abs(difference);
  return "Chasing side had lost " + count + (difference > 0 ? " more" : " fewer")
    + (count === 1 ? " wicket" : " wickets");
}
