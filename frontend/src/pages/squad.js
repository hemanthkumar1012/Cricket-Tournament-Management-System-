export const roles = ["BATTER", "BOWLER", "ALL_ROUNDER", "WICKET_KEEPER"];

export function parseSquad(text) {
  const players = [];
  const errors = [];
  text.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) return;
    const [raw, position = "All rounder", extra] = line.split("|");
    const name = raw.trim();
    const role = position.trim().toUpperCase().replace(/[ -]+/g, "_");
    const prefix = "Line " + (index + 1) + " · ";
    if (extra != null) errors.push(prefix + "Use only one | between the name and role.");
    else if (!name || name.length > 120) errors.push(prefix + "Enter a name of up to 120 characters.");
    else if (!roles.includes(role)) errors.push(prefix + "Check the player’s role.");
    else players.push({ name, role });
  });
  if (players.length > 50) errors.push("Add up to 50 players at a time.");
  return { players, errors };
}

export function repeatedNames(players, squad) {
  const key = player => player.name.toLowerCase().trim().replace(/\s+/g, " ");
  const seen = new Set(squad.map(key));
  const repeated = new Map();
  for (const player of players) {
    const name = key(player);
    if (seen.has(name)) repeated.set(name, player.name);
    seen.add(name);
  }
  return [...repeated.values()];
}
