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
  return { runs, wickets, balls, count: recent.length };
}

// The over feed arrives newest first. Reconstruct totals before applying any player filters.
export function deliveryScores(events, end) {
  const scores = new Map();
  if (!end) return scores;
  let { runs, wickets } = end;
  for (const event of events) {
    scores.set(event.sequence, { runs, wickets });
    runs -= event.runsOffBat + event.extraRuns;
    if (event.wicket) wickets--;
  }
  return scores;
}
