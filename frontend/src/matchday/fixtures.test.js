import { expect, it } from "vitest";
import { winMethod, headToHead, fixtureDay, matchGroups, matchesSearch, scoreFor, startTime } from "./fixtures";

const match = {
  id: 12,
  team1: { id: 1, name: "West Stars", shortName: "WS" },
  team2: { id: 2, name: "Kings" },
  venue: "Oval",
  innings: [
    { battingTeam: { id: 2 }, runs: 158 },
    { battingTeam: { id: 1 }, runs: 0 },
  ],
};

it("shows the right score when the visitors bat first, including a zero", () => {
  expect(scoreFor(match, match.team1).runs).toBe(0);
  expect(scoreFor(match, match.team2).runs).toBe(158);
  expect(scoreFor(match, {})).toBeNull();
  expect(scoreFor({}, match.team1)).toBeNull();
});

it("orders fixtures and results in opposite directions, keeping unknown dates last", () => {
  const dates = ["2026-04-12", null, "2026-04-11"];
  const games = (status) => dates.map((scheduledAt) => ({ status, scheduledAt }));
  const groups = matchGroups([
    ...games("SCHEDULED"),
    ...games("COMPLETED"),
    { status: "INNINGS_BREAK" },
  ]);
  expect(groups.upcoming.map((m) => m.scheduledAt)).toEqual([dates[2], dates[0], null]);
  expect(groups.results.map((m) => m.scheduledAt)).toEqual([dates[0], dates[2], null]);
  expect(groups.live).toHaveLength(1);
  expect(startTime({ scheduledAt: "invalid" })).toBeNull();
});

it.each(["  WesT ", "ws", "kings", "oval", "#12"])("finds fixtures by %s", (query) => {
  expect(matchesSearch(match, query)).toBe(true);
  expect(matchesSearch({}, query)).toBe(false);
});

it("matches a tournament name even when the two sides also play league games", () => {
  expect(matchesSearch({cupName:"Campus Cup"}, " campus ")).toBe(true);
  expect(matchesSearch({venue:"Oval"}, "campus")).toBe(false);
});

it("keeps matches without a result on the results board", () => {
  const game = { status: "ABANDONED" };
  expect(matchGroups([game]).results).toEqual([game]);
});

it("does not show a zero score before the chase has started", () => {
  const game = { status: "INNINGS_BREAK", innings: [{ number: 2, battingTeam: match.team1, runs: 0 }] };
  expect(scoreFor(game, match.team1)).toBeNull();
  expect(scoreFor({ ...game, status: "LIVE" }, match.team1).runs).toBe(0);
});

it("keeps an exact match reference separate from longer numbers", () => {
  expect(matchesSearch(match, "#1")).toBe(false);
  expect(matchesSearch(match, " #12 ")).toBe(true);
});

it("filters fixtures by the displayed calendar date near midnight", () => {
  const scheduledAt = new Date(2026, 11, 22, 0, 5).toISOString();
  expect(fixtureDay({ scheduledAt })).toBe("2026-12-22");
  expect(fixtureDay({})).toBe("");
});

it("warns about the same start time for a team or ground, excluding washouts", async () => {
  const { simultaneousFixture } = await import("./fixtures");
  const match = { id: 1, team1: { id: 1 }, team2: { id: 2 }, venue: "Oval", scheduledAt: "2026-12-24T15:30:00" };
  const form = { scheduledAt: "2026-12-24T15:30", team1Id: "4", team2Id: "3", venue: " oval " };
  expect(simultaneousFixture([match], form)).toBe(match);
  expect(simultaneousFixture([{ ...match, status: "ABANDONED" }], form)).toBeUndefined();
  expect(simultaneousFixture([match], { ...form, venue: "", team2Id: "1" })).toBe(match);
});

it("separates a tie from a washout and excludes unfinished games", () => {
  const games = [1, 1, 2, null].map(id => ({ status: "COMPLETED", winner: id ? { id } : null }));
  games.push({ status: "ABANDONED" }, { status: "LIVE" });
  expect(headToHead(games, "1")).toEqual({ won: 2, lost: 1, tied: 1, noResult: 1 });
  expect(headToHead(games, "2").won).toBe(1);
});

it("finds a result by the winning margin", () => {
  expect(matchesSearch({ ...match, result: "Kings won by 4 runs" }, "4 runs")).toBe(true);
});

it("identifies a successful chase by batting order even when the home side bats second", () => {
  const game = { ...match, status: "COMPLETED",
    innings: match.innings.map((inn, i) => ({ ...inn, number: i + 1 })) };
  expect(winMethod({ ...game, winner: match.team1 })).toBe("chase");
  expect(winMethod({ ...game, winner: match.team2 })).toBe("defend");
  expect(winMethod(game)).toBeNull();
});

it("combines two opponents, a venue and an exact fixture number", () => {
  expect(matchesSearch(match, "Kings  ws OVAL #12")).toBe(true);
  expect(matchesSearch(match, "Oval #1")).toBe(false);
});

it("keeps simultaneous results in the same order after a refresh", () => {
  const games = [2, 4, 1].map(id => ({ id, status: "COMPLETED", scheduledAt: "2027-01-01T10:00" }));
  expect(matchGroups(games).results.map(game => game.id)).toEqual([4, 2, 1]);
});
