import { expect, it } from "vitest";
import { dismissalScore, incomingEnd } from "./DismissalRuns";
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

it.each(["STUMPED", "HIT_WICKET"])("credits %s off a wide without advancing the over", async type => {
  const api = practiceApi();
  const { strikerId, nonStrikerId, bowlerId } = (await api.match(4)).innings[1];
  const match = await api.recordBall(4, {
    strikerId,
    nonStrikerId,
    bowlerId,
    wicket: true,
    playerOutId: strikerId,
    dismissalType: type,
    ...dismissalScore(type, "WIDE", 0),
  });
  expect(match.innings[1]).toMatchObject({ wickets: 1, runs: 14, legalBalls: 7, extras: 1 });
});

it("rejects a run-out once the winning runs have been completed", async () => {
  const api = practiceApi();
  const inn = (await api.match(4)).innings[1];
  const { strikerId, nonStrikerId, bowlerId } = inn;
  await api.recordBall(4, { strikerId, nonStrikerId, bowlerId, runsOffBat: 6,
    extraType: "NONE", extraRuns: 0, wicket: false });
  await expect(api.recordBall(4, { strikerId, nonStrikerId, bowlerId, wicket: true,
    playerOutId: strikerId, dismissalType: "RUN_OUT", ...dismissalScore("RUN_OUT", "NONE", 4),
  })).rejects.toThrow("winning run");
  expect((await api.match(4)).innings[1].wickets).toBe(0);
});

it("records the no-ball penalty and completed extras when the bat misses", () => {
  expect(dismissalScore("RUN_OUT", "NO_BALL_EXTRAS", 2)).toEqual({
    extraType: "NO_BALL", runsOffBat: 0, extraRuns: 3,
  });
});

it("accounts for a change of ends on the last legal ball", () => {
  expect(incomingEnd(true, 0, false)).toBe("striker");
  expect(incomingEnd(true, 1, false)).toBe("non-striker");
  expect(incomingEnd(false, 0, true)).toBe("striker");
  expect(incomingEnd(false, 1, true)).toBe("non-striker");
});
