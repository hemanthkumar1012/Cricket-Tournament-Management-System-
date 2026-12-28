import { expect, it } from "vitest";
import { chaseSummary } from "./chase";

function chase(ballsLeft, runsNeeded) {
  return {
    status: "LIVE",
    currentInnings: 2,
    innings: [{ number: 1 }, { number: 2, battingTeam: { name: "Stars" }, ballsLeft, runsNeeded }],
  };
}

it("uses legal deliveries remaining, including a partial over", () => {
  expect(chaseSummary(chase(7, 10))).toBe("Stars need 10 off 7 balls · Required rate 8.57");
  expect(chaseSummary(chase(1, 2))).toContain("2 off 1 ball ·");
});

it("hides chase calculations when the innings ends or data is missing", () => {
  expect(chaseSummary(chase(0, 2))).toBeNull();
  expect(chaseSummary(chase(4, 0))).toBeNull();
  expect(chaseSummary(chase(null, 1))).toBeNull();
  expect(chaseSummary({ ...chase(6, 1), status: "COMPLETED" })).toBeNull();
  expect(chaseSummary({ status: "LIVE" })).toBeNull();
});

it("shows the target at the break even before the chase has openers", () => {
  const first = { number: 1, bowlingTeam: { name: "Kings" }, runs: 125 };
  expect(chaseSummary({ status: "INNINGS_BREAK", innings: [first] })).toBe("Kings need 126 to win");
});
