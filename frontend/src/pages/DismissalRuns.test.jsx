import { expect, it } from "vitest";
import { dismissalScore } from "./DismissalRuns";
import { practiceApi } from "../practice/tournament";

it.each([
  ["WIDE", 1, 0, 2],
  ["NO_BALL", 1, 1, 1],
  ["LEG_BYE", 2, 0, 2],
  ["NONE", 1, 1, 0],
])("credits completed runs on a %s run-out", (type, runs, bat, extras) => {
  expect(dismissalScore("RUN_OUT", type, runs)).toEqual({
    extraType: type,
    runsOffBat: bat,
    extraRuns: extras,
  });
});

it("credits a stumping on a wide without advancing the over", async () => {
  const api = practiceApi();
  const { strikerId, nonStrikerId, bowlerId } = (await api.match(4)).innings[1];
  const match = await api.recordBall(4, {
    strikerId,
    nonStrikerId,
    bowlerId,
    wicket: true,
    playerOutId: strikerId,
    dismissalType: "STUMPED",
    ...dismissalScore("STUMPED", "WIDE", 0),
  });
  expect(match.innings[1]).toMatchObject({ wickets: 1, runs: 14, legalBalls: 7, extras: 1 });
});
