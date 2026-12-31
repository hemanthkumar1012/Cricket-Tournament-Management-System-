import { it, expect } from "vitest";
import { standings } from "./standings";

it("shares points for a washout without including unfinished scores in net run rate", () => {
  const team1 = { id: 1, name: "Reds" };
  const team2 = { id: 2, name: "Blues" };
  const match = { team1, team2, status: "ABANDONED", innings: [
    { battingTeam: team1, bowlingTeam: team2, runs: 18, legalBalls: 6 },
  ] };
  for (const row of standings([team1, team2], [match, { ...match, cupName: "Cup" }]))
    expect(row).toMatchObject({ played: 1, tiedNoResult: 1, tied: 0, noResult: 1, netRunRate: 0, points: 1 });
});

it("keeps the five latest league results and leaves the fixture list in place", () => {
  const teams = [{ id: 1, name: "A" }, { id: 2, name: "B" }];
  const matches = Array.from({ length: 7 }, (_, id) => ({
    team1: teams[0], team2: teams[1], id, status: "ABANDONED", cupName: id === 6 ? "Cup" : null,
  }));
  expect(standings(teams, matches)[0].form.map(r => r.matchId)).toEqual([5, 4, 3, 2, 1]);
  expect(standings(teams, matches)[0].form[0]).toMatchObject({ opponent: "B", opponentId: 2 });
  expect(matches[0].id).toBe(0);
});

it("keeps undated results behind dated fixtures even for an archived league", () => {
  const teams = [{ id: 1, name: "A" }, { id: 2, name: "B" }];
  const match = { team1: teams[0], team2: teams[1], status: "ABANDONED" };
  const rows = standings(teams, [
    { ...match, id: 2 }, { ...match, id: 1, scheduledAt: "1969-12-31T00:00:00Z" },
  ]);
  expect(rows[0].form.map(entry => entry.matchId)).toEqual([1, 2]);
});
