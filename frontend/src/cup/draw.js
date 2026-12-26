import { simultaneousFixture } from "../matchday/fixtures";

function checkBooking(game, matches) {
  const clash = simultaneousFixture(matches, {
    ...game, team1Id: game.team1.id, team2Id: game.team2.id,
  });
  if (clash) throw new Error("A team or the ground is already booked for match #" + clash.id + ".");
  return game;
}

export function roundName(slot) {
  if (slot === 1) return "Final";
  if (slot < 4) return "Semi-final " + (slot - 1);
  if (slot < 8) return "Quarter-final " + (slot - 3);
  return "Round of 16 · " + (slot - 7);
}

export function localTime(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function openingDraw({ name, teamIds, start, interval, venue, overs }, teams, matches) {
  if (!name.trim() || !venue.trim() || !Number.isFinite(Date.parse(start)))
    throw new Error("Enter the cup name, venue and start time.");
  if (matches.some((m) => m.cupName?.toLowerCase() === name.trim().toLowerCase()))
    throw new Error("A cup with this name already exists.");
  if (![4, 8, 16].includes(teamIds.length) || new Set(teamIds).size !== teamIds.length)
    throw new Error("Choose 4, 8 or 16 different teams.");
  if (
    !Number.isInteger(overs) ||
    overs < 1 ||
    overs > 50 ||
    !Number.isInteger(interval) ||
    interval < 1 ||
    interval > 1440
  )
    throw new Error("Choose 1 to 50 overs and a gap of 1 to 1,440 minutes.");
  const sides = teamIds.map((id) => teams.find((t) => t.id === id));
  if (sides.some((t) => !t || t.players.length < 2))
    throw new Error("Each team needs at least two players.");
  const count = sides.length / 2;
  return Array.from({ length: count }, (_, i) => {
    const time = new Date(start);
    time.setMinutes(time.getMinutes() + i * interval);
    return checkBooking({
      cupName: name.trim(),
      cupSlot: count + i,
      cupAttempt: 1,
      team1: sides[2 * i],
      team2: sides[2 * i + 1],
      venue: venue.trim(),
      oversPerInnings: overs,
      scheduledAt: localTime(time),
    }, matches);
  });
}

export function nextFixture(sources, venue, start, matches = []) {
  if (!venue.trim() || !Number.isFinite(Date.parse(start)))
    throw new Error("Enter the venue and start time.");
  if (![1, 2].includes(sources.length)) throw new Error("Choose one tie or two winners.");
  for (const m of sources) {
    if (!m.cupName || m.status !== "COMPLETED" || m.advancedTo)
      throw new Error("Refresh the draw and check the completed matches.");
    if (!Number.isFinite(Date.parse(m.scheduledAt)) || Date.parse(start) <= Date.parse(m.scheduledAt))
      throw new Error("Choose a time after the earlier fixtures.");
  }
  const [a, b] = [...sources].sort((x, y) => x.cupSlot - y.cupSlot);
  const replay = sources.length === 1 && !a.winner;
  // The two halves of slot n are numbered 2n and 2n + 1.
  if (
    !replay &&
    (sources.length !== 2 ||
      !a.winner ||
      !b.winner ||
      a.cupName !== b.cupName ||
      a.oversPerInnings !== b.oversPerInnings ||
      a.winner.id === b.winner.id ||
      a.cupSlot % 2 ||
      b.cupSlot !== a.cupSlot + 1)
  )
    throw new Error("Check the two qualifying results.");
  return checkBooking({
    cupName: a.cupName,
    cupSlot: replay ? a.cupSlot : a.cupSlot / 2,
    cupAttempt: replay ? a.cupAttempt + 1 : 1,
    team1: replay ? a.team1 : a.winner,
    team2: replay ? a.team2 : b.winner,
    venue: venue.trim(),
    scheduledAt: start,
    oversPerInnings: a.oversPerInnings,
  }, matches);
}

export function bracket(matches) {
  const latest = new Map();
  for (const game of matches) {
    if (!latest.has(game.cupSlot) || latest.get(game.cupSlot).cupAttempt < game.cupAttempt)
      latest.set(game.cupSlot, game);
  }
  const rounds = [];
  const highest = Math.max(0, ...latest.keys());
  const openingSize = highest ? 2 ** Math.floor(Math.log2(highest)) : 0;
  for (let count = openingSize; count >= 1; count /= 2) {
    rounds.push(
      Array.from({ length: count }, (_, i) => {
        const slot = count + i;
        const game = latest.get(slot);
        const parents = [latest.get(2 * slot), latest.get(2 * slot + 1)];
        const winners = parents.every(
          (p) => p?.status === "COMPLETED" && p.winner && !p.advancedTo,
        );
        const tie = game?.status === "COMPLETED" && !game.winner && !game.advancedTo;
        return {
          slot,
          game,
          parents,
          sources: tie ? [game] : !game && winners ? parents : [],
          history: matches.filter((m) => m.cupSlot === slot && m !== game)
            .sort((a, b) => a.cupAttempt - b.cupAttempt),
        };
      }),
    );
  }
  return rounds;
}
