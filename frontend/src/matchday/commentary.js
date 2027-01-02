import { describeBall } from "../lib/scoreFormat";

const outcomes = {
  All: () => true,
  "Wides and no-balls": event => ["WIDE", "NO_BALL"].includes(event.extraType),
  "Running": event => [1, 2, 3, 5].includes(event.runsOffBat),
  "Threes": event => event.runsOffBat === 3,
  "Singles": event => event.runsOffBat === 1,
  "Twos": event => event.runsOffBat === 2,
  "Notes": event => Boolean(event.commentary?.trim()),
  "Dot balls": event => event.runsOffBat + event.extraRuns === 0,
  "Bowler wickets": event => Boolean(event.wicket && event.dismissalType && event.dismissalType !== "RUN_OUT"),
  "Run-outs": event => event.dismissalType === "RUN_OUT",
  "Fours": event => event.runsOffBat === 4,
  "Sixes": event => event.runsOffBat === 6,
  "Wickets": event => Boolean(event.wicket),
  "Boundaries": event => [4, 6].includes(event.runsOffBat),
  "Wides": event => event.extraType === "WIDE",
  "No-balls": event => event.extraType === "NO_BALL",
  "Byes": event => event.extraType === "BYE",
  "Leg byes": event => event.extraType === "LEG_BYE",
  "Extras": event => event.extraRuns > 0,
};

export const deliveryFilters = Object.keys(outcomes);

export function matchingDeliveries(commentary, { partner, facing, bowler, query, over, filter }) {
  const term = query.trim().toLowerCase();
  const sequence = /^#([0-9]+)$/.exec(term);
  const position = /^([0-9]+)[.]([1-6])$/.exec(term);
  return commentary.filter(event => {
    if (partner && String(event.nonStrikerId) !== partner) return false;
    if (facing && String(event.strikerId) !== facing) return false;
    if (bowler && String(event.bowlerId) !== bowler) return false;
    if (position && (event.overNumber !== Number(position[1]) + 1 || event.ballInOver !== Number(position[2]))) return false;
    if (sequence && event.sequence !== Number(sequence[1])) return false;
    if (!sequence && !position && term && ![event.striker, event.nonStriker, event.bowler, event.playerOut, event.commentary,
      describeBall(event), event.dismissalType?.replaceAll("_", " "), event.label]
      .some(value => value?.toLowerCase().includes(term))) return false;
    if (over && String(event.overNumber) !== over) return false;
    return outcomes[filter](event);
  });
}

export function deliveryCount(events, filter) {
  return events.reduce((count, event) => count + Number(outcomes[filter](event)), 0);
}
