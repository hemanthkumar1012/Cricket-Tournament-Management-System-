export function standings(teams, matches) {
  const rows = new Map(
    teams.map((team) => [
      team.id,
      {
        teamId: team.id,
        team: team.name,
        shortName: team.shortName,
        form: [],
        battedFirst: 0, defended: 0, chased: 0, chaseWins: 0,
        extrasReceived: 0, extrasGiven: 0, wicketsLost: 0, wicketsTaken: 0,
        tossWins: 0, winsAfterToss: 0,
        played: 0,
        won: 0,
        lost: 0,
        tiedNoResult: 0,
        tied: 0,
        noResult: 0,
        points: 0,
        scored: 0,
        faced: 0,
        unusedBalls: 0,
        unusedBowlingBalls: 0,
        conceded: 0,
        bowled: 0,
      },
    ]),
  );
  const results = matches.filter(m => !m.cupName && ["COMPLETED", "ABANDONED"].includes(m.status));
  const start = match => {
    const time = Date.parse(match.scheduledAt);
    return Number.isFinite(time) ? time : -Infinity;
  };
  results.sort((a, b) => start(b) - start(a) || b.id - a.id);
  for (const match of results) {
    for (const side of [match.team1, match.team2]) {
      const { form } = rows.get(side.id);
      if (form.length < 5) {
        const outcome = match.status === "ABANDONED" ? "NR"
          : !match.winner ? "T" : match.winner.id === side.id ? "W" : "L";
        const rival = side.id === match.team1.id ? match.team2 : match.team1;
        form.push({ matchId: match.id, outcome, opponentId: rival.id, opponent: rival.name, result: match.result });
      }
    }
  }
  for (const match of matches) {
    if (match.cupName || match.status !== "ABANDONED") continue;
    for (const side of [match.team1, match.team2]) {
      const row = rows.get(side.id);
      row.played++;
      row.tiedNoResult++;
      row.noResult++;
      row.points++;
    }
  }
  for (const match of matches.filter((m) => !m.cupName && m.status === "COMPLETED")) {
    for (const innings of match.innings) {
      const batting = rows.get(innings.battingTeam.id);
      const bowling = rows.get(innings.bowlingTeam.id);
      batting.played++;
      if (match.tossWinner?.id === batting.teamId) {
        batting.tossWins++;
        if (match.winner?.id === batting.teamId) batting.winsAfterToss++;
      }
      const first = innings.number === 1;
      if (first) batting.battedFirst++;
      else batting.chased++;
      if (!match.winner) {
        batting.tiedNoResult++;
        batting.tied++;
        batting.points++;
      } else if (match.winner.id === batting.teamId) {
        batting.won++;
        if (first) batting.defended++;
        else batting.chaseWins++;
        batting.points += 2;
      } else batting.lost++;
      const balls =
        innings.wickets >= innings.wicketLimit ? match.oversPerInnings * 6 : innings.legalBalls;
      batting.extrasReceived += innings.extras || 0;
      batting.wicketsLost += innings.wickets || 0;
      bowling.extrasGiven += innings.extras || 0;
      bowling.wicketsTaken += innings.wickets || 0;
      batting.scored += innings.runs;
      batting.faced += balls;
      batting.unusedBalls += balls - innings.legalBalls;
      bowling.conceded += innings.runs;
      bowling.unusedBowlingBalls += balls - innings.legalBalls;
      bowling.bowled += balls;
    }
  }
  const rate = (runs, balls) => (balls ? (runs * 6) / balls : 0);
  return Array.from(rows.values(), (row) => ({
    ...row,
    netRunRate: Math.round((rate(row.scored, row.faced) - rate(row.conceded, row.bowled)) * 1000) / 1000,
  })).sort(
    (a, b) => b.points - a.points || b.netRunRate - a.netRunRate || b.won - a.won || a.team.toLowerCase().localeCompare(b.team.toLowerCase()) || a.teamId - b.teamId,
  );
}
