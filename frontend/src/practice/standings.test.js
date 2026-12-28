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
