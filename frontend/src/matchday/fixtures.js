export function teamName(team) {
  return team?.name || team?.teamName || "TBC";
}

export function scoreFor(match, team) {
  if (team?.id == null) return null;
  return match.innings?.find(innings => innings.battingTeam?.id === team.id &&
    !(match.status === "INNINGS_BREAK" && innings.number === 2)) ?? null;
}

export function isLive(match) {
  return match.status === "LIVE" || match.status === "INNINGS_BREAK";
}

export function startTime(match) {
  const time = Date.parse(match.scheduledAt);
  return Number.isFinite(time) ? time : null;
}

function byDate(a, b, newestFirst) {
  const first = startTime(a);
  const second = startTime(b);
  if (first == null && second == null) return newestFirst ? (b.id ?? 0) - (a.id ?? 0) : (a.id ?? 0) - (b.id ?? 0);
  if (first == null) return 1;
  if (second == null) return -1;
  const order = second - first || (b.id ?? 0) - (a.id ?? 0);
  return newestFirst ? order : -order;
}

export function matchGroups(matches) {
  const live = matches.filter(isLive);
  const upcoming = matches
    .filter((m) => m.status === "SCHEDULED")
    .sort((a, b) => byDate(a, b, false));
  const results = matches
    .filter((m) => ["COMPLETED", "ABANDONED"].includes(m.status))
    .sort((a, b) => byDate(a, b, true));
  return { live, upcoming, results };
}

export function matchesSearch(match, query) {
  const term = query.trim().toLowerCase();
  if (/^#\d+$/.test(term)) return String(match.id) === term.slice(1);
  const words = term.split(/\s+/);
  const fields = [
    match.team1?.shortName,
    match.team2?.shortName,
    teamName(match.team1),
    teamName(match.team2),
    match.venue,
    match.cupName,
    match.result,
    "#" + match.id,
  ].filter(Boolean).map(value => value.toLowerCase());
  return words.every(word => /^#\d+$/.test(word)
    ? word === "#" + match.id
    : fields.some(value => value.includes(word)));
}

export function fixtureDay(match) {
  const time = startTime(match);
  if (time == null) return "";
  const date = new Date(time);
  const pad = number => String(number).padStart(2, "0");
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
}

export function simultaneousFixture(matches, form) {
  if (!form.scheduledAt) return null;
  const teams = [Number(form.team1Id), Number(form.team2Id)];
  const venue = form.venue.trim().toLowerCase();
  return matches.find(match =>
    match.status !== "ABANDONED" && startTime(match) === Date.parse(form.scheduledAt) &&
    (teams.includes(match.team1.id) || teams.includes(match.team2.id) ||
      (venue && match.venue?.trim().toLowerCase() === venue)),
  );
}

export function headToHead(matches, side) {
  const record = { won: 0, lost: 0, tied: 0, noResult: 0 };
  for (const match of matches) {
    if (match.status === "ABANDONED") record.noResult++;
    if (match.status !== "COMPLETED") continue;
    if (!match.winner) record.tied++;
    else if (String(match.winner.id) === side) record.won++;
    else record.lost++;
  }
  return record;
}

export function winMethod(match) {
  if (match.status !== "COMPLETED" || !match.winner) return null;
  const winningInnings = match.innings?.find(inn => inn.battingTeam.id === match.winner.id);
  if (!winningInnings) return null;
  return winningInnings.number === 1 ? "defend" : "chase";
}
