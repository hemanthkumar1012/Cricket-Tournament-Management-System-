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
