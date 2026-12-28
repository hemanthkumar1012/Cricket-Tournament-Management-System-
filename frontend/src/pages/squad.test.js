import { expect, it } from "vitest";
import { parseSquad, repeatedNames } from "./squad";

it("reports every incorrect row using its original line number", () => {
  const { players, errors } = parseSquad("Asha\r\n\nDev | Keeper\n | Bowler\nRam | Batter | 2");
  expect(players).toEqual([{ name: "Asha", role: "ALL_ROUNDER" }]);
  expect(errors.map(message => message.slice(0, 6))).toEqual(["Line 3", "Line 4", "Line 5"]);
});

it("flags names already registered or pasted twice without excluding namesakes", () => {
  const { players } = parseSquad("Sai  Ram\nMeera\nMEERA | Bowler");
  expect(repeatedNames(players, [{ name: "sai ram" }])).toEqual(["Sai  Ram", "MEERA"]);
  expect(players).toHaveLength(3);
});
