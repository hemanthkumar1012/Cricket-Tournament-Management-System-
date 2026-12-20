import { expect, it } from "vitest";
import { openingDraw, bracket, nextFixture } from "./draw";
import { practiceApi, sampleTournament } from "../practice/tournament";

const setup = {
  name: "Campus Cup",
  teamIds: [4, 2, 1, 3],
  venue: "Oval",
  overs: 1,
  interval: 60,
  start: "2027-01-08T09:00",
};
const start = "2027-01-08T12:00";
it("rejects duplicate sides and leaves existing fixtures alone", async () => {
  const api = practiceApi();
  await expect(api.createCup({ ...setup, teamIds: [1, 2, 3, 1] })).rejects.toThrow();
  expect(await api.matches()).toHaveLength(6);
  await api.createCup(setup);
  await expect(api.createCup(setup)).rejects.toThrow();
  expect((await api.match(8)).scheduledAt).toBe("2027-01-08T10:00");
});

it("keeps tied matches in the same slot until there is a winner", () => {
  const draw = openingDraw(setup, sampleTournament().teams, []);
  draw.forEach((game) => (game.status = "COMPLETED"));
  expect(() => nextFixture(draw, "Oval", start)).toThrow();
  const replay = nextFixture([draw[0]], "Oval", start);
  expect(replay).toMatchObject({ cupSlot: 2, cupAttempt: 2 });
  expect(bracket([...draw, replay])[0][0].history).toEqual([draw[0]]);
});

it.each([4, 8, 16])("advances %i teams to one champion without repeat pairings", (size) => {
  const teams = Array.from({ length: size }, (_, id) => ({ id, players: [{}, {}] }));
  const games = openingDraw({ ...setup, teamIds: teams.map((t) => t.id) }, teams, []);
  let time = new Date("2027-01-09T10:00");
  while (games.length < size - 1) {
    const before = games.length;
    for (const m of games) {
      m.status = "COMPLETED";
      m.winner = m.team2;
    }
    for (const { sources } of bracket(games).flat()) {
      if (sources.length) games.push(nextFixture(sources, "Oval", time.toISOString()));
    }
    expect(games.length).toBeGreaterThan(before);
    time.setDate(time.getDate() + 1);
  }
  expect(games.at(-1).cupSlot).toBe(1);
  expect(games.at(-1).team2.id).toBe(size - 1);
});
