import { describe, expect, it } from "vitest";
import { ballTone, describeBall, formatBallLabel, formatOvers, formatRate } from "./scoreFormat";

describe("score formatting", () => {
  it("formats overs from legal balls rather than decimal fractions", () => {
    expect(formatOvers(87)).toBe("14.3");
    expect(formatOvers(90)).toBe("15.0");
  });

  it("formats rates to two decimal places", () => {
    expect(formatRate(8)).toBe("8.00");
  });

  it("uses cricket labels for deliveries", () => {
    expect(formatBallLabel({ wicket: true })).toBe("W");
    expect(formatBallLabel({ extraType: "WIDE", extraRuns: 2 })).toBe("Wd+1");
    expect(formatBallLabel({ extraType: "NO_BALL", extraRuns: 1 })).toBe("Nb");
    expect(formatBallLabel({ extraType: "NO_BALL", extraRuns: 1, runsOffBat: 4 })).toBe("Nb+4");
    expect(ballTone("Nb+4")).toBe("extra");
    expect(formatBallLabel({ extraType: "NONE", runsOffBat: 4 })).toBe("4");
  });

  it("maps boundary, wicket and extras to distinct chips", () => {
    expect(ballTone("4")).toBe("four");
    expect(ballTone("6")).toBe("six");
    expect(ballTone("W")).toBe("wicket");
    expect(ballTone("Wd")).toBe("extra");
  });
});

it("describes deliveries without repeating abbreviated chip labels", () => {
  expect(describeBall({ runsOffBat: 0 })).toBe("Dot ball");
  expect(describeBall({ runsOffBat: 1 })).toBe("1 run");
  expect(describeBall({ extraType: "NO_BALL", runsOffBat: 4, extraRuns: 1 })).toBe("No-ball · 5 runs (4 off the bat)");
  expect(describeBall({ commentary: "Quick single" })).toBe("Quick single");
});

it("shows the scoreboard change alongside a dismissal", () => {
  const event = { wicket:true, extraType:"WIDE", extraRuns:1, dismissalType:"STUMPED", playerOut:"Ravi" };
  expect(formatBallLabel(event)).toBe("W+1");
  expect(ballTone("W+1")).toBe("wicket");
  expect(describeBall(event)).toBe("Ravi stumped on a wide · 1 run");
});

it("keeps the dismissal and extra visible alongside a scorer’s note", () => {
  expect(describeBall({ wicket: true, dismissalType: "STUMPED", playerOut: "Anu",
    extraType: "WIDE", extraRuns: 1, commentary: "Quick work" }))
    .toBe("Anu stumped on a wide · 1 run · Quick work");
});

it("identifies the source of runs on a run-out", () => {
  const out = { wicket: true, dismissalType: "RUN_OUT", playerOut: "Ravi" };
  expect(describeBall({ ...out, extraType: "LEG_BYE", extraRuns: 1 })).toBe("Ravi run out · 1 leg bye");
  expect(describeBall({ ...out, extraType: "BYE", extraRuns: 2 })).toBe("Ravi run out · 2 byes");
});
