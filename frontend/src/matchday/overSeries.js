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
