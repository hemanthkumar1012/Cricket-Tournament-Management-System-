import { expect, it } from "vitest";
import { acceptUpdate } from "./updates";

it("keeps the correction when an earlier delivery arrives late", () => {
  const before = { id: 2, nextSequence: 8, runs: 60 };
  const undo = { id: 2, nextSequence: 9, runs: 54 };
  expect(acceptUpdate(before, undo)).toBe(undo);
  expect(acceptUpdate(undo, before)).toBe(undo);
  const start = { ...undo, status: "LIVE" };
  expect(acceptUpdate(undo, start)).toBe(start);
});
