import { expect, it } from "vitest";
import { practiceApi } from "./tournament";

it("derives the sample table from three results, including a tie", async () => {
  const api = practiceApi();
  const teams = await api.teams();
  expect(teams).toHaveLength(6);
  expect(teams.every((t) => t.players.length === 11)).toBe(true);
  const table = await api.standings();
  expect(table.reduce((total, t) => total + t.points, 0)).toBe(6);
  expect(table.filter((t) => t.tiedNoResult)).toHaveLength(2);
  expect((await api.matches()).filter((m) => m.status === "SCHEDULED")).toHaveLength(2);
});

it("replays the chase after undo, including after a page reload", async () => {
  let raw;
  const storage = {
    getItem: () => raw,
    setItem: (_, value) => {
      raw = value;
    },
  };
  const api = practiceApi(storage);
  const before = await api.match(4);
  const inn = before.innings[1];
  const ball = {
    strikerId: inn.strikerId,
    nonStrikerId: inn.nonStrikerId,
    bowlerId: inn.bowlerId,
    runsOffBat: 6,
    extraType: "NONE",
    extraRuns: 0,
    wicket: false,
  };
  await api.recordBall(4, ball);
  const final = await api.recordBall(4, ball);
  expect(final.status).toBe("COMPLETED");
  expect(final.innings[1].runsNeeded).toBeNull();
  expect((await api.standings()).reduce((sum, row) => sum + row.points, 0)).toBe(8);
  const reopened = practiceApi(storage);
  expect((await reopened.undoLastBall(4)).status).toBe("LIVE");
  expect((await reopened.undoLastBall(4)).innings).toEqual(before.innings);
  expect((await reopened.standings()).reduce((sum, row) => sum + row.points, 0)).toBe(6);
});

it("updates squads on scheduled matches and accepts a new fixture", async () => {
  const api = practiceApi();
  const team = await api.createTeam({ name: "Test XI", captain: "Asha" });
  const match = await api.createMatch({ team1Id: team.id, team2Id: 1, oversPerInnings: 1 });
  await api.addPlayer(team.id, { name: "Asha", role: "BATTER" });
  expect((await api.match(match.id)).team1.players[0].name).toBe("Asha");
  await expect(api.createTeam({ name: " Test XI ", captain: "Asha" })).rejects.toThrow("already");
});

it("requires a replacement after a wicket and refunds a wide on undo", async () => {
  const api = practiceApi();
  const inn = (await api.match(4)).innings[1];
  const ball = {
    strikerId: inn.strikerId,
    nonStrikerId: inn.nonStrikerId,
    bowlerId: inn.bowlerId,
    runsOffBat: 0,
    extraType: "WIDE",
    extraRuns: 1,
    wicket: false,
  };
  const wide = (await api.recordBall(4, ball)).innings[1];
  expect(wide.legalBalls).toBe(inn.legalBalls);
  expect(wide.extras).toBe(1);
  expect((await api.undoLastBall(4)).innings[1].extras).toBe(0);
  await api.recordBall(4, {
    ...ball,
    extraType: "NONE",
    extraRuns: 0,
    wicket: true,
    dismissalType: "CAUGHT",
    playerOutId: inn.strikerId,
  });
  await expect(api.recordBall(4, ball)).rejects.toThrow("yet to bat");
  expect((await api.match(4)).innings[1].wickets).toBe(1);
});

it("keeps a personal league separate from the example results", async () => {
  const records = new Map();
  const store = {
    getItem: (key) => records.get(key),
    setItem: (key, value) => records.set(key, value),
  };
  const league = practiceApi(store, true);
  expect(await league.matches()).toEqual([]);
  await league.createTeam({ name: "Campus XI", captain: "Jaya" });
  expect((await practiceApi(store, true).teams())[0].name).toBe("Campus XI");
  expect(await practiceApi(store).teams()).toHaveLength(6);
});

it("rejects stale delivery and undo requests even after the score returns to its original value", async () => {
  const api = practiceApi();
  const { nextSequence, innings } = await api.match(4);
  const { strikerId, nonStrikerId, bowlerId } = innings[1];
  const dot = {
    strikerId,
    nonStrikerId,
    bowlerId,
    runsOffBat: 0,
    extraType: "NONE",
    extraRuns: 0,
    wicket: false,
  };
  const saved = await api.recordBall(4, dot, nextSequence);
  await expect(api.recordBall(4, dot, nextSequence)).rejects.toThrow(/changed/);
  await expect(api.undoLastBall(4, nextSequence)).rejects.toThrow(/changed/);
  await api.undoLastBall(4, saved.nextSequence);
  await expect(api.recordBall(4, dot, nextSequence)).rejects.toThrow(/changed/);
});

it("does not allow a run-out after the chase has been won", async () => {
  const api = practiceApi();
  const { strikerId, nonStrikerId, bowlerId } = (await api.match(4)).innings[1];
  const players = { strikerId, nonStrikerId, bowlerId };
  for (const runsOffBat of [6, 2])
    await api.recordBall(4, { ...players, runsOffBat, extraType: "NONE", extraRuns: 0, wicket: false });
  await expect(api.recordBall(4, {
    ...players, runsOffBat: 2, extraType: "NONE", extraRuns: 0,
    wicket: true, dismissalType: "RUN_OUT", playerOutId: strikerId,
  })).rejects.toThrow(/winning run/);
  expect((await api.match(4)).innings[1].runsNeeded).toBe(2);
});

it("keeps the chase openers and original timestamps after undoing the first chase ball", async () => {
  const api = practiceApi();
  const before = await api.match(4);
  const opening = before.openers[1];
  let result;
  for (let i = 0; i < 7; i++) result = await api.undoLastBall(4);
  expect(result.status).toBe("LIVE");
  expect(result.innings[1]).toMatchObject({ strikerId: opening.strikerId, bowlerId: opening.bowlerId, runs: 0 });
  expect(result.events[0].createdAt).toBe(before.events[0].createdAt);
});

it("keeps commentary separate for the two innings", async () => {
  const api = practiceApi();
  expect((await api.commentary(4, 1)).events).toHaveLength(12);
  expect((await api.commentary(4, 2)).events).toHaveLength(7);
  expect((await api.commentary(4)).events).toHaveLength(19);
});

it("uses the displayed three-decimal net run rate for league ranking", async () => {
  const rows = await practiceApi().standings();
  for (const row of rows) expect(row.netRunRate).toBe(Number(row.netRunRate.toFixed(3)));
});

it.each([
  ["NO_BALL", 3, 2, null],
  ["WIDE", 1, 2, null],
  ["NO_BALL", 1, 0, "CAUGHT"],
  ["WIDE", 2, 0, "STUMPED"],
  ["WIDE", 2, 0, "HIT_WICKET"],
  ["NO_BALL", 1, 0, "HIT_WICKET"],
  ["NONE", 0, -1, null],
])("leaves the score intact for invalid %s deliveries", async (extraType, extraRuns, runsOffBat, dismissalType) => {
  const api = practiceApi();
  const before = await api.match(4);
  const { strikerId, nonStrikerId, bowlerId } = before.innings[1];
  await expect(api.recordBall(4, {
    strikerId, nonStrikerId, bowlerId, extraType, extraRuns, runsOffBat,
    wicket: !!dismissalType, dismissalType, playerOutId: dismissalType ? strikerId : null,
  })).rejects.toThrow();
  expect(await api.match(4)).toEqual(before);
});

it("keeps the last saved squad when storage is full", async () => {
  const api = practiceApi({ getItem: () => null, setItem() { throw new Error("Quota"); } }, true);
  await expect(api.createTeam({ name: "Hill XI", captain: "Uma" })).rejects.toThrow("storage");
  expect(await api.teams()).toEqual([]);
});

it("does not mix both commentary feeds for an invalid innings", async () => {
  await expect(practiceApi().commentary(4, 3)).rejects.toThrow("innings");
});

it("rejects unknown toss decisions before committing a practice fixture", async () => {
  const api = practiceApi();
  const match = (await api.matches()).find(m => m.status === "SCHEDULED");
  await expect(api.saveToss(match.id, { winnerTeamId: match.team1.id, decision: "FIELD" }))
    .rejects.toThrow("bat or bowl");
  expect(await api.match(match.id)).not.toHaveProperty("tossDecision");
});

it("rolls back a mixed squad and assigns distinct IDs on retry", async () => {
  const api = practiceApi(undefined, true);
  const team = await api.createTeam({ name: "Hill XI", captain: "Ram" });
  const ram = { name: "Ram", role: "BATTER" };
  await expect(api.addSquad(team.id, [ram, { ...ram, name: " " }])).rejects.toThrow("name");
  expect((await api.team(team.id)).players).toHaveLength(0);
  const saved = await api.addSquad(team.id, [ram, { name: "Uma", role: "BOWLER" }]);
  expect(saved.players.map(p => p.id)).toEqual([1, 2]);
});

it("normalises optional team details like the server", async () => {
  const team = await practiceApi().createTeam({ name: " New XI ", captain: " Uma ", shortName: " " });
  expect(team).toMatchObject({ name: "New XI", captain: "Uma", shortName: null });
});

it("isolates temporary match data from changes made by the caller", async () => {
  const api = practiceApi();
  const match = await api.match(4);
  match.innings.pop();
  expect((await api.match(4)).innings).toHaveLength(2);
});

it("never reuses a withdrawn delivery number in local commentary", async () => {
  const api = practiceApi();
  const before = await api.match(4);
  const undone = await api.undoLastBall(4);
  const ball = before.events.at(-1);
  await api.recordBall(4, ball);
  expect((await api.commentary(4, 2)).events[0].sequence).toBe(undone.nextSequence);
});

it("adds a wide to this over without moving the ball count and removes it on undo", async () => {
  const api = practiceApi();
  const before = (await api.match(4)).innings[1];
  const { strikerId, nonStrikerId, bowlerId } = before;
  const saved = await api.recordBall(4, { strikerId, nonStrikerId, bowlerId, runsOffBat: 0,
    extraType: "WIDE", extraRuns: 1, wicket: false });
  const over = before.overScores.at(-1);
  expect(saved.innings[1].overScores.at(-1)).toEqual({ ...over, conceded: over.conceded + 1, runs: over.runs + 1, extras: over.extras + 1 });
  expect(saved.innings[1].extrasByType.WIDE).toBe(1);
  expect((await api.undoLastBall(4)).innings[1]).toEqual(before);
});

it("allows a pre-match washout only once", async () => {
  const api = practiceApi();
  const fixture = (await api.matches()).find(m => m.status === "SCHEDULED");
  const game = await api.match(fixture.id);
  await api.recordWashout(game.id, game.nextSequence);
  await expect(api.recordWashout(game.id, game.nextSequence)).rejects.toThrow("changed");
  expect((await api.match(game.id)).status).toBe("ABANDONED");
});

it("keeps each stand in its own innings and restores the pair after undo", async () => {
  const api = practiceApi();
  const [first, chase] = (await api.match(4)).innings;
  const { strikerId, nonStrikerId, bowlerId } = chase;
  const wide = { strikerId, nonStrikerId, bowlerId, runsOffBat: 0, extraType: "WIDE", extraRuns: 1 };
  const result = await api.recordBall(4, {
    ...wide, wicket: true, dismissalType: "STUMPED", playerOutId: strikerId,
  });
  expect(result.innings[0].partnerships).toEqual(first.partnerships);
  expect(result.innings[1].partnerships).toEqual([
    { ...chase.partnerships[0], runs: chase.runs + 1, balls: chase.legalBalls, broken: true },
  ]);
  const replacement = chase.battingTeam.players.find(p => ![strikerId, nonStrikerId].includes(p.id));
  const next = await api.recordBall(4, { ...wide, strikerId: replacement.id, wicket: false });
  expect(next.innings[1].partnerships[1]).toEqual({
    firstRuns: 0, secondRuns: 0, firstBalls: 0, secondBalls: 0, first: replacement.name, second: chase.nonStriker, runs: 1, balls: 0, broken: false,
  });
  await api.undoLastBall(4);
  expect((await api.undoLastBall(4)).innings[1].partnerships).toEqual(chase.partnerships);
});

it("can review an opening over after it leaves the recent feed", async () => {
  const events = Array.from({ length: 120 }, (_, index) => ({
    sequence: index + 1, overNumber: Math.floor(index / 6) + 1,
  }));
  const match = { id: 1, events, oversPerInnings: 20, openers: [{ offset: 0 }] };
  const api = practiceApi({ getItem: () => JSON.stringify({ matches: [match] }) });
  const recent = await api.commentary(1, 1);
  expect(recent.events).toHaveLength(100);
  expect(recent.hasMore).toBe(true);
  const older = await api.commentary(1, 1, null, recent.events.at(-1).sequence);
  expect(older.events).toHaveLength(20);
  expect(older.hasMore).toBe(false);
  expect(older.events[0].sequence).toBe(20);
  expect((await api.commentary(1, 1, 1)).events.map(ball => ball.sequence)).toEqual([6, 5, 4, 3, 2, 1]);
  await expect(api.commentary(1, 1, 21)).rejects.toThrow("over");
});

it("rotates strike for five runs without crediting a boundary", async () => {
  const api = practiceApi();
  const { strikerId, nonStrikerId, bowlerId } = (await api.match(4)).innings[1];
  const game = await api.recordBall(4, { strikerId, nonStrikerId, bowlerId, runsOffBat: 5,
    extraType: "NONE", extraRuns: 0, wicket: false });
  expect(game.innings[1].strikerId).toBe(nonStrikerId);
  expect(game.innings[1].runs).toBe(18);
});

it("removes the bowler’s extra delivery when a wide is undone", async () => {
  const api = practiceApi();
  const { strikerId, nonStrikerId, bowlerId } = (await api.match(4)).innings[1];
  const figures = match => match.innings[1].bowlingCard.find(row => row.playerId === bowlerId);
  const before = figures(await api.match(4));
  const ball = { strikerId, nonStrikerId, bowlerId, runsOffBat: 0, wicket: false };
  const saved = await api.recordBall(4, { ...ball, extraType: "WIDE", extraRuns: 3 });
  expect(figures(saved).wideRuns).toBe(before.wideRuns + 3);
  expect(figures(saved).wides).toBe(before.wides + 1);
  expect(figures(await api.undoLastBall(4))).toEqual(before);
  const dot = await api.recordBall(4, { ...ball, extraType: "NONE", extraRuns: 0 });
  expect(figures(dot).dotBalls).toBe(before.dotBalls + 1);
});

it("rejects a toss correction and a match start from an outdated scorer", async () => {
  const api = practiceApi();
  const game = await api.match(5);
  const choice = { winnerTeamId: game.team1.id, decision: "BAT" };
  await api.saveToss(5, choice, game.nextSequence);
  await expect(api.saveToss(5, { ...choice, decision: "BOWL" }, game.nextSequence)).rejects.toThrow("changed");
  await expect(api.startMatch(5, {}, game.nextSequence)).rejects.toThrow("changed");
  expect((await api.match(5)).tossDecision).toBe("BAT");
});

it("blocks a clashing league match but allows a replacement after a washout", async () => {
  const api = practiceApi();
  const slot = { team1Id: 1, team2Id: 2, scheduledAt: "2030-03-05T09:00", oversPerInnings: 5 };
  const game = await api.createMatch(slot);
  await expect(api.createMatch({ ...slot, team2Id: 3 })).rejects.toThrow("booked");
  await api.recordWashout(game.id, 1);
  expect((await api.createMatch(slot)).status).toBe("SCHEDULED");
});

it("keeps the fixture ID when moving play and prevents changes after the toss", async () => {
  const api = practiceApi();
  const game = await api.match(5);
  const time = { venue: "Park", scheduledAt: "2028-02-05T15:00" };
  const moved = await api.reschedule(5, time, game.nextSequence);
  expect(moved).toMatchObject({ ...time, id: 5 });
  await expect(api.reschedule(5, time, game.nextSequence)).rejects.toThrow("changed");
  await api.saveToss(5, { winnerTeamId: game.team1.id, decision: "BAT" });
  await expect(api.reschedule(5, time)).rejects.toThrow("toss");
});

it("checks the optional start time and trims practice ground names", async () => {
  const api = practiceApi();
  const booking = { team1Id: 1, team2Id: 2, venue: "  City Park ", oversPerInnings: 5 };
  await expect(api.createMatch({ ...booking, scheduledAt: "invalid" })).rejects.toThrow("valid start");
  expect((await api.createMatch(booking)).venue).toBe("City Park");
});
