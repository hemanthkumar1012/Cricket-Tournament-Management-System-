import { expect, it } from "vitest";
import { matchingDeliveries } from "./commentary";

const ball = { overNumber: 1, striker: "Anu", strikerId: 4, bowlerId: 7, runsOffBat: 4,
  extraRuns: 1, extraType: "NO_BALL", commentary: "Through cover" };
const pick = (filter, fields = {}) => matchingDeliveries([ball], { filter, query: "", ...fields });

it("combines the striker, bowler, over and note without matching a namesake", () => {
  expect(pick("Notes", { facing: "4", bowler: "7", query: " COVER ", over: "1" })).toEqual([ball]);
  expect(pick("Fours", { facing: "5" })).toEqual([]);
  expect(pick("All", { bowler: "8" })).toEqual([]);
  expect(pick("Notes", { over: "2" })).toEqual([]);
});

it("finds a four off a no-ball in both categories", () => {
  for (const filter of ["Fours", "Boundaries", "Extras", "No-balls"]) expect(pick(filter)).toEqual([ball]);
  for (const filter of ["Singles", "Twos", "Sixes", "Byes", "Leg byes"]) expect(pick(filter)).toEqual([]);
});

it("keeps completed bat runs separate from running byes", () => {
  const three = { runsOffBat: 3, extraRuns: 0 };
  const bye = { runsOffBat: 0, extraRuns: 3 };
  for (const filter of ["Running", "Threes"]) {
    expect(matchingDeliveries([three, bye, ball], { query: "", filter })).toEqual([three]);
  }
});

it("finds every attempt at a ball, including an illegal delivery", () => {
  const wide = { overNumber: 2, ballInOver: 3, extraType: "WIDE" };
  const legal = { ...wide, extraType: "NONE" };
  expect(matchingDeliveries([wide, legal, ball], { query: "1.3", filter: "All" })).toEqual([wide, legal]);
});

it("distinguishes partners with the same name by squad ID", () => {
  const options = { partner: "8", query: "", filter: "All" };
  const first = { nonStriker: "Raj", nonStrikerId: 8 };
  expect(matchingDeliveries([first, { ...first, nonStrikerId: 9 }], options)).toEqual([first]);
});

it("separates wickets credited to the bowler from run-outs", () => {
  const caught = { wicket: true, dismissalType: "CAUGHT" };
  const events = [caught, { wicket: true, dismissalType: "RUN_OUT" }];
  expect(matchingDeliveries(events, { query: "", filter: "Bowler wickets" })).toEqual([caught]);
});

it("groups wides and no-balls without counting legal extras", () => {
  const wide = { extraType: "WIDE" };
  expect(matchingDeliveries([wide, ball, { extraType: "BYE" }],
    { query: "", filter: "Wides and no-balls" })).toEqual([wide, ball]);
});

it("distinguishes repeated attempts at the same ball using the sequence", () => {
  const attempts = [12, 11, 1].map(sequence => ({ ...ball, sequence, ballInOver: 2 }));
  expect(matchingDeliveries(attempts, { query: "#1", filter: "All" })).toEqual([attempts[2]]);
});
