import { expect, it } from "vitest";
import { wicketComparison, overMilestones, deliveryScores, overSeries, compareOvers, recentOvers } from "./overSeries";

it("keeps the balls in a partial over separate from the running score", () => {
  const overs = [
    { runs: 7, wickets: 1, legalBalls: 6 },
    { runs: 2, wickets: 0, legalBalls: 0 },
  ];
  expect(overSeries(overs, true)[1]).toEqual({ runs: 9, wickets: 1, legalBalls: 0 });
  expect(overSeries(overs, false)[1].runs).toBe(2);
});

it("compares cumulative scores only at the end of the same completed over", () => {
  const over = (number, runs, legalBalls = 6) => ({ number, runs, wickets: 0, legalBalls });
  const first = [over(1, 8), over(2, 2), over(3, 6)];
  const second = [over(1, 4), over(2, 8), over(3, 10, 3)];
  expect(compareOvers(first, second).map(row => row.difference)).toEqual([-4, 2]);
  expect(compareOvers(second, first)).toHaveLength(2);
  expect(compareOvers(first, [])).toEqual([]);
});

it("includes a new over starting with a wide in the five most recent overs", () => {
  const overs = Array.from({ length: 5 }, () => ({ runs: 4, wickets: 1, legalBalls: 6 }));
  overs.push({ runs: 1, wickets: 0, legalBalls: 0 });
  expect(recentOvers(overs)).toEqual({ runs: 17, wickets: 4, balls: 24, count: 5 });
});

it("limits recent form to the selected overs, including an unfinished one", () => {
  expect(recentOvers([{ runs: 8 }, { runs: 2, wickets: 1, legalBalls: 1 }], 1))
    .toEqual({ runs: 2, wickets: 1, balls: 1, count: 1 });
});

it("uses delivery sequences for two attempts at the same position after undo", () => {
  const events = [
    { sequence: 8, runsOffBat: 0, extraRuns: 0, wicket: true },
    { sequence: 6, runsOffBat: 0, extraRuns: 1, wicket: false },
    { sequence: 5, runsOffBat: 2, extraRuns: 0, wicket: false },
  ];
  expect([...deliveryScores(events, { runs: 31, wickets: 2 }).values()]).toEqual([
    { runs: 31, wickets: 2 }, { runs: 31, wickets: 1 }, { runs: 30, wickets: 1 },
  ]);
});

it("withholds a running score while the feed still includes an undone boundary", () => {
  const over = { number: 2, runs: 0, wickets: 0, legalBalls: 1 };
  const ball = { overNumber: 2, runsOffBat: 4, extraRuns: 0, sequence: 9 };
  expect(deliveryScores([ball], { runs: 10, wickets: 1 }, over).size).toBe(0);
  expect(deliveryScores([{ ...ball, runsOffBat: 0 }], { runs: 10, wickets: 1 }, over).get(9))
    .toEqual({ runs: 10, wickets: 1 });
});

it("withholds a stale feed after a single is corrected to a bye", () => {
  const over = { number: 1, runs: 1, extras: 1, wickets: 0, legalBalls: 1 };
  const old = { overNumber: 1, runsOffBat: 1, extraRuns: 0, sequence: 1 };
  expect(deliveryScores([old], over, over).size).toBe(0);
  expect(deliveryScores([{ ...old, runsOffBat: 0, extraRuns: 1 }], over, over).size).toBe(1);
});

it("keeps each fifty in the over where the team passed it, even after a large extra", () => {
  expect(overMilestones([{ number: 1, runs: 49 }, { number: 2, runs: 51 }, { number: 3, runs: 1 }]))
    .toEqual([{ mark: 50, number: 2 }, { mark: 100, number: 2 }]);
});

it("avoids a partial extras tally when an older over has no breakdown", () => {
  const over = { runs: 2, wickets: 0, legalBalls: 1, boundaries: 0, dots: 1, extras: 2 };
  const mixed = [{ ...over, extras: undefined }, over];
  expect(recentOvers(mixed).extras).toBeUndefined();
  expect(recentOvers(mixed, 1)).toMatchObject({ dots: 1, boundaries: 0, extras: 2 });
});

it("compares wickets lost from the chasing side’s perspective", () => {
  const first = { wickets: 2 };
  const second = { wickets: 1 };
  expect(wicketComparison({ first, second })).toContain("1 fewer wicket");
  expect(wicketComparison({ first: second, second: first })).toContain("1 more wicket");
});
