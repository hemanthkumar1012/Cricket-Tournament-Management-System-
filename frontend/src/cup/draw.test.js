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

it("replays a tie, protects the qualifiers and keeps the league table unchanged", async () => {
  let data;
  const storage = {
    getItem: () => data,
    setItem: (_, value) => {
      data = value;
    },
  };
  const api = practiceApi(storage);
  const league = await api.standings();
  await api.createCup(setup);
  async function play(id, tie = false) {
    const m = await api.match(id);
    await api.saveToss(id, { winnerTeamId: m.team1.id, decision: "BAT" });
    for (const side of [m.team1, m.team2]) {
      const other = side === m.team1 ? m.team2 : m.team1;
      const openers = {
        strikerId: side.players[0].id,
        nonStrikerId: side.players[1].id,
        bowlerId: other.players[0].id,
      };
      await api.startMatch(id, openers);
      const chase = side === m.team2 && !tie;
      for (let i = 0; i < (chase ? 1 : 6); i++)
        await api.recordBall(id, {
          ...openers,
          runsOffBat: chase ? 1 : 0,
          extraType: "NONE",
          extraRuns: 0,
          wicket: false,
        });
    }
  }
  await play(7, true);
  await play(8);
  const advance = (matchIds) =>
    api.advanceCup({ matchIds, start: "2027-01-08T15:00", venue: "Oval" });
  await expect(advance([7, 8])).rejects.toThrow();
  await api.advanceCup({ matchIds: [7], start, venue: "Oval" });
  await play(9);
  await expect(api.advanceCup({ matchIds: [8, 9], start: "2027-01-08T15:00", venue: "Oval",
    expected: [1, 1] })).rejects.toThrow("changed");
  expect((await api.match(8)).advancedTo).toBeUndefined();
  await advance([8, 9]);
  await expect(advance([8, 9])).rejects.toThrow();
  await expect(api.undoLastBall(9)).rejects.toThrow(/locked/);
  await play(10);
  expect((await practiceApi(storage).match(10)).winner.id).toBe(3);
  expect(await api.standings()).toEqual(league);
});

it("will not create a self fixture or combine different over limits", () => {
  const games = openingDraw(setup, sampleTournament().teams, []);
  games.forEach(game => { game.status = "COMPLETED"; game.winner = games[0].team1; });
  expect(() => nextFixture(games, "Oval", start)).toThrow();
  games[1].winner = games[1].team1;
  games[1].oversPerInnings++;
  expect(() => nextFixture(games, "Oval", start)).toThrow();
});

it("keeps a partially loaded draw in integer slots and lists tied attempts in order", () => {
  const games = [3, 1, 2].map(cupAttempt => ({ cupSlot: 4, cupAttempt }));
  const rounds = bracket(games);
  expect(rounds.map(round => round.length)).toEqual([4, 2, 1]);
  expect(rounds[0][0].history.map(game => game.cupAttempt)).toEqual([1, 2]);
  expect(rounds[2][0].slot).toBe(1);
});

it("requires a dated result before a replay can be scheduled", () => {
  const [tie] = openingDraw(setup, sampleTournament().teams, []);
  tie.status = "COMPLETED";
  tie.scheduledAt = null;
  expect(() => nextFixture([tie], "Oval", start)).toThrow("after");
});

it("reports a clash in the second pairing before adding either fixture", async () => {
  const api = practiceApi();
  await api.createMatch({ team1Id: 1, team2Id: 3, venue: "Park", oversPerInnings: 5,
    scheduledAt: "2027-01-08T10:00" });
  await expect(api.createCup(setup)).rejects.toThrow("match #7");
  expect(await api.matches()).toHaveLength(7);
});
