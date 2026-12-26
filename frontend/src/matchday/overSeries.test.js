import { expect, it } from "vitest";
import { overSeries } from "./overSeries";

it("keeps the balls in a partial over separate from the running score", () => {
  const overs = [
    { runs: 7, wickets: 1, legalBalls: 6 },
    { runs: 2, wickets: 0, legalBalls: 0 },
  ];
  expect(overSeries(overs, true)[1]).toEqual({ runs: 9, wickets: 1, legalBalls: 0 });
  expect(overSeries(overs, false)[1].runs).toBe(2);
});
