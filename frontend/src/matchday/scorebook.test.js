import { expect, it } from "vitest";
import { practiceApi } from "../practice/tournament";
import { scorebook } from "./scorebook";

it("includes both teams and the final result in a saved scorecard", async () => {
  const game = await practiceApi().match(1);
  const text = scorebook(game);
  expect(text).toContain("Innings 1 · Tirupati Titans 22/1");
  expect(text).toContain("Innings 2 · Coastal Kings");
  expect(text).toContain("Fall of wickets");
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
});
