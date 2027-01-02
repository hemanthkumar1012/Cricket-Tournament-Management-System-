import { expect, it } from "vitest";
import { rankings } from "./rankings";
import { sampleTournament } from "../practice/tournament";

it("counts a partial over as deliveries and combines figures before rounding", () => {
  const game = (id, figures) => ({
    id,
    status: "LIVE",
    innings: [
      {
        bowlingTeam: { id: 1 },
        bowlingCard: [{ playerId: 1, player: "Ram", runs: 5, wickets: 1, ...figures }],
      },
    ],
  });
  const [row] = rankings([game(1, { overs: "1.5" }), game(2, { legalBalls: 1 })], "wickets");
  expect(row).toMatchObject({ value: 2, balls: 12, rate: "5.00", average: "5.00", bowlingStrikeRate: "6.00" });
  expect(rankings([game(1, { overs: "0.0" })], "wickets")[0].rate).toBe("—");
});

it("keeps namesakes separate and shares ranks for equal scores", () => {
  const card = [10, 10, 4, 0].map((runs, playerId) => ({
    playerId,
    player: "Kiran",
    runs,
    balls: 5,
  }));
  const match = { status: "COMPLETED", innings: [{ battingTeam: { id: 1 }, battingCard: card }] };
  const rows = rankings([match, { ...match, status: "ABANDONED" }], "runs");
  expect(rows.map((r) => r.rank)).toEqual([1, 1, 3]);
  expect(rows[0].rate).toBe("200.00");
  expect(rows.map(row => row.playerId)).toEqual([0, 1, 2]);
});

it("links a batter's sixes to the correct team's matches", () => {
  const rows = rankings(sampleTournament().matches, "sixes", "1");
  expect(rows.length).toBeGreaterThan(0);
  expect(rows[0].appearances.map((a) => a.matchId)).toEqual([1, 4]);
  expect(rows.every((r) => r.team.id === 1)).toBe(true);
});

it("ranks individual innings separately from aggregate runs", () => {
  const games = [27, 43].map((runs, id) => ({
    id, status: "COMPLETED", innings: [{
      battingTeam: { id: 1 }, battingCard: [{ playerId: 8, player: "Uma", runs, balls: 22 }],
    }],
  }));
  expect(rankings(games, "highest")[0].value).toBe(43);
  expect(rankings(games, "runs")[0].value).toBe(70);
});

it("includes wicketless bowlers in maiden rankings", () => {
  const games = [{ status: "LIVE", innings: [{ bowlingTeam: { id: 1 },
    bowlingCard: [{ playerId: 1, player: "Ram", runs: 4, legalBalls: 12, wickets: 0, maidens: 1 }],
  }] }];
  expect(rankings(games, "maidens")[0]).toMatchObject({ value: 1, rate: "2.00" });
});

it("counts the runs from fours and sixes without counting extras", () => {
  const innings = { battingTeam: { id: 1 }, battingCard: [
    { playerId: 1, player: "Asha", runs: 23, balls: 8, fours: 2, sixes: 2 },
  ] };
  expect(rankings([{ status: "LIVE", innings: [innings] }], "boundaryRuns")[0].value).toBe(20);
});

it("ranks the best single innings separately from total wickets", () => {
  const games = [2, 3].map((wickets, id) => ({ id, status: "COMPLETED", innings: [{
    bowlingTeam: { id: 1 }, bowlingCard: [{ playerId: 1, player: "Dev", wickets, runs: 18, legalBalls: 12 }],
  }] }));
  expect(rankings(games, "bestWickets")[0].value).toBe(3);
  expect(rankings(games, "wickets")[0].value).toBe(5);
});

it("filters by the opposing side even when the player bowls", () => {
  const { matches } = sampleTournament();
  const { battingTeam, bowlingTeam } = matches[0].innings[0];
  const rows = rankings(matches, "runs", String(battingTeam.id), String(bowlingTeam.id));
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.flatMap(row => row.appearances).every(a => a.opponent.id === bowlingTeam.id)).toBe(true);
  expect(rankings(matches, "runs", String(battingTeam.id), String(battingTeam.id))).toEqual([]);
});

it("keeps older bowling cards without dot counts out of the dot ball ranking", () => {
  const game = dotBalls => ({ status: "LIVE", innings: [{ bowlingTeam: { id: 2 },
    bowlingCard: [{ playerId: 4, player: "Sai", dotBalls, legalBalls: 6, runs: 4 }] }] });
  const [row] = rankings([game(undefined), game(4), game(3)], "dotBalls");
  expect(row).toMatchObject({ value: 7, rate: "4.00", balls: 12 });
});

it("distinguishes the number of boundaries from runs scored in boundaries", () => {
  const matches = [{ status: "COMPLETED", innings: [{ battingTeam: { id: 3 },
    battingCard: [{ playerId: 4, player: "Anu", balls: 6, runs: 14, fours: 2, sixes: 1 }] }] }];
  expect(rankings(matches, "boundaries")[0].value).toBe(3);
  expect(rankings(matches, "boundaryRuns")[0].value).toBe(14);
});

it("counts earlier sixes when an older innings lacks a boundary breakdown", () => {
  const games = [2, undefined].map(sixes => ({ status: "COMPLETED", innings: [{
    battingTeam: { id: 1 }, battingCard: [{ playerId: 1, player: "Sai", runs: 18, balls: 10, sixes }],
  }] }));
  expect(rankings(games, "sixes")[0].value).toBe(2);
});

it("isolates performances in the chase", () => {
  const rows = rankings(sampleTournament().matches, "runs", "", "", "2");
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.flatMap(row => row.appearances).every(a => a.innings === 2)).toBe(true);
});

it("applies the minimum balls across matches before awarding ranks", () => {
  const game = { status: "COMPLETED", innings: [{ battingTeam: { id: 2 }, battingCard: [
    { playerId: 1, player: "A", balls: 2, runs: 12 }, { playerId: 2, player: "B", balls: 3, runs: 5 },
  ] }] };
  const rows = rankings([game, game], "runs", "", "", "", 6);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ rank: 1, name: "B" });
});

it("includes unbeaten runs in the batting average without charging a dismissal", () => {
  const games = ["not out", "caught"].map(howOut => ({ status: "COMPLETED", innings: [{
    battingTeam: { id: 4 }, battingCard: [{ playerId: 2, player: "Sai", runs: 15, balls: 6, howOut }],
  }] }));
  expect(rankings(games, "runs")[0].average).toBe("30.00");
  expect(rankings(games.slice(0, 1), "runs")[0].average).toBe("—");
});

it("counts a scoreless appearance towards the minimum innings", () => {
  const games = [8, 0].map(runs => ({ status: "COMPLETED", innings: [{
    battingTeam: { id: 2 }, battingCard: [{ playerId: 1, player: "Raj", runs, balls: 3 }],
  }] }));
  expect(rankings(games, "runs", "", "", "", 6, 2)).toHaveLength(1);
  expect(rankings(games, "runs", "", "", "", 6, 3)).toHaveLength(0);
});

it("counts a century once in the list of scores of fifty or more", () => {
  const games = [49, 50, 100].map(runs => ({ status: "LIVE", innings: [{
    battingTeam: { id: 2 }, battingCard: [{ playerId: 1, player: "Anu", runs, balls: 34 }],
  }] }));
  expect(rankings(games, "milestones")[0].value).toBe(2);
});

it("keeps wickets from different innings separate for three-wicket hauls", () => {
  const games = [2, 2, 3, 5].map(wickets => ({ status: "COMPLETED", innings: [{
    bowlingTeam: { id: 2 }, bowlingCard: [{ playerId: 1, player: "Dev", wickets, runs: 10, overs: "2.0" }],
  }] }));
  expect(rankings(games, "hauls")[0]).toMatchObject({ value: 2, wickets: 12 });
});

it("keeps boundary and non-boundary runs separate for each appearance", () => {
  const { matches } = sampleTournament();
  for (const row of rankings(matches, "nonBoundaryRuns")) {
    const boundaries = rankings(matches, "boundaryRuns").find(other => other.name === row.name);
    expect(row.value + (boundaries?.value || 0)).toBe(row.runs);
  }
});

it("reports results from the player’s side for both batting and bowling", () => {
  const { matches } = sampleTournament();
  for (const metric of ["runs", "dotBalls"]) {
    const rows = rankings(matches, metric);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      for (const game of row.appearances) {
        const match = matches.find(item => item.id === game.matchId);
        if (match.status === "LIVE") expect(game.result).toBeNull();
        else if (!match.winner) expect(game.result).toBe("Tied");
        else expect(game.result).toBe(match.winner.id === game.opponent.id ? "Lost" : "Won");
      }
    }
  }
});

it("ranks aggregate rates and includes a maiden but excludes a spell without a legal ball", () => {
  const game = (runs, balls) => {
    const team = { id: 1 };
    const card = [
      { playerId: 1, player: "Uma", runs, balls, legalBalls: balls },
      { playerId: 2, player: "Ravi", runs: 0, balls: 6, legalBalls: 6 },
      { playerId: 3, player: "Raj", runs: 1, balls: 0, legalBalls: 0 },
    ];
    return { status: "LIVE", innings: [{ battingTeam: team, bowlingTeam: team, battingCard: card, bowlingCard: card }] };
  };
  const matches = [game(4, 1), game(2, 5)];
  expect(rankings(matches, "strikeRate").map(row => row.rate)).toEqual(["100.00", "0.00"]);
  expect(rankings(matches, "economy").map(row => row.rate)).toEqual(["0.00", "6.00"]);
});

it("filters results from the bowler’s side and leaves live games out of ties", () => {
  const game = { status: "COMPLETED", winner: { id: 1 }, innings: [{
    battingTeam: { id: 1 }, bowlingTeam: { id: 2 },
    bowlingCard: [{ player: "Raj", playerId: 2, wickets: 2, runs: 8, overs: "1.3" }],
  }] };
  const filter = result => rankings([game, { ...game, status: "LIVE", winner: null }],
    "wickets", "", "", "", 0, 0, result);
  expect(filter("Lost")[0].value).toBe(2);
  expect(filter("Won")).toHaveLength(0);
  expect(filter("Tied")).toHaveLength(0);
});
