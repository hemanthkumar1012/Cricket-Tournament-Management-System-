import { describe, expect, it } from "vitest";
import { ballTone, formatBallLabel, formatOvers, formatRate } from "./scoreFormat";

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
