import { expect, it } from "vitest";
import { practiceApi } from "../practice/tournament";
import { scorebook } from "./scorebook";

it("includes both teams and the final result in a saved scorecard", async () => {
  const game = await practiceApi().match(1);
  const text = scorebook(game);
  expect(text).toContain("Innings 1 · Tirupati Titans 22/1");
  expect(text).toContain("Innings 2 · Coastal Kings");
  expect(text).toContain("Fall of wickets");
  expect(text).toContain("Partnerships · Runs (legal balls)");
  expect(text).not.toContain(" · Batting");
  expect(text).toContain(game.result);
});

it("leaves the empty chase out of the innings break", async () => {
  const game = await practiceApi().match(1);
  const text = scorebook({ ...game, status: "INNINGS_BREAK", result: null });
  expect(text).toContain("Target 23");
  expect(text).not.toContain("Innings 2");
});

it("keeps the target and remaining equation in a downloaded chase", async () => {
  const game = await practiceApi().match(4);
  const text = scorebook(game);
  expect(text).toContain("Target " + (game.innings[0].runs + 1));
  expect(text).toContain("Required rate");
  const chase = game.innings[1];
  const rows = text.split("\n").filter(row => /^Over [0-9]/.test(row));
  expect(rows.at(-1)).toMatch(new RegExp(chase.runs + "/" + chase.wickets + "$"));
});

it("separates byes from bowler extras in the saved innings", async () => {
  const game = await practiceApi().match(4);
  Object.assign(game.innings[0], { extras: 5, extrasByType: { WIDE: 1, LEG_BYE: 4 } });
  expect(scorebook(game)).toContain("Extras 5 · Wides 1 · No-balls 0 · Byes 0 · Leg byes 4");
});
