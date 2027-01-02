import { simultaneousFixture } from "../matchday/fixtures";
import { openingDraw, nextFixture } from "../cup/draw";
import { startInnings, deliver } from "./score";
import { standings } from "./standings";

function fixture(id, team1, team2, venue, oversPerInnings, scheduledAt) {
  return {
    id,
    team1,
    team2,
    venue,
    oversPerInnings,
    scheduledAt,
    status: "SCHEDULED",
    innings: [],
    events: [],
    openers: [],
    currentInnings: 0,
  };
}

function addFixture(matches, item) {
  const game = { ...fixture(matches.length + 1), ...structuredClone(item) };
  matches.push(game);
  return game;
}

function begin(match, selection) {
  startInnings(match, selection);
  match.openers[match.currentInnings - 1] = { ...selection, offset: match.events.length };
}

// Derive stands from the full delivery log so older saved matches work after an upgrade.
function matchView(view) {
  view.nextSequence ??= view.events.length + 1;
  for (const innings of view.innings) innings.partnerships = [];
  const split = view.openers[1]?.offset ?? view.events.length;
  let openingId;
  view.events.forEach((event, index) => {
    const stands = view.innings[index < split ? 0 : 1].partnerships;
    if (!stands.length || stands.at(-1).broken) {
      openingId = event.strikerId;
      stands.push({ firstRuns: 0, secondRuns: 0, firstBalls: 0, secondBalls: 0,
        first: event.striker, second: event.nonStriker, runs: 0, balls: 0, broken: false });
    }
    const stand = stands.at(-1);
    if (event.strikerId === openingId) stand.firstRuns += event.runsOffBat;
    else stand.secondRuns += event.runsOffBat;
    stand.runs += event.runsOffBat + event.extraRuns;
    if (event.extraType !== "WIDE" && event.extraType !== "NO_BALL") {
      stand.balls++;
      if (event.strikerId === openingId) stand.firstBalls++;
      else stand.secondBalls++;
    }
    stand.broken = Boolean(event.wicket);
  });
  return view;
}

function undo(match) {
  if (match.advancedTo)
    throw new Error("This result is locked for fixture #" + match.advancedTo + ".");
  if (!match.events.length) throw new Error("There are no deliveries to undo.");
  const deliveries = match.events.slice(0, -1);
  const openers = match.openers;
  Object.assign(match, {
    innings: [],
    events: [],
    currentInnings: 0,
    status: "SCHEDULED",
    result: null,
    winner: null,
    openers: [],
  });
  begin(match, openers[0]);
  deliveries.forEach((ball, index) => {
    if (index === openers[1]?.offset) begin(match, openers[1]);
    deliver(match, ball);
  });
  // Undoing the first ball of the chase must keep the confirmed openers.
  if (openers[1]?.offset === deliveries.length) begin(match, openers[1]);
}

const squads = [
  ["Tirupati Titans", "TT", "Ravi Aditya Kiran Yash Nikhil Varun Rishi Dev Harsha Mohan Arjun"],
  ["Coastal Kings", "CK", "Aman Vikram Rahul Sai Akhil Sanjay Rohit Vijay Teja Surya Mani"],
  ["Deccan Stars", "DS", "Ishaan Kabir Ayaan Rohan Ajay Shiva Pranav Karthik Naveen Anand Venu"],
  ["Vizag Waves", "VW", "Siddhu Abhi Vinay Sandeep Suraj Ashok Tarun Abhay Rakesh Ram Krishna"],
  ["Guntur Falcons", "GF", "Chandu Ganesh Mahesh Arvind Roshan Vijay Vikas Ali Amar Hari Vasu"],
  [
    "Rayalaseema Royals",
    "RR",
    "Srikanth Kunal Gopi Abhinav Deepak Ranjit Bharath Raja Nithin Jay Arif",
  ],
];

export function sampleTournament(now = Date.now()) {
  const teams = squads.map(([name, shortName, names], index) => {
    const players = names.split(" ").map((name, i) => ({
      name,
      id: 100 * (index + 1) + i + 1,
      role: i === 0 ? "WICKET_KEEPER" : i < 4 ? "BATTER" : i < 7 ? "ALL_ROUNDER" : "BOWLER",
    }));
    return { id: index + 1, name, shortName, captain: players[0].name, players };
  });
  const matches = [];
  function game(home, away, ground, days, innings = []) {
    const match = fixture(
      matches.length + 1,
      teams[home],
      teams[away],
      ground,
      2,
      new Date(now + days * 86400000).toISOString(),
    );
    if (innings.length) {
      match.tossWinner = match.team1;
      match.tossDecision = "BAT";
    }
    for (const runs of innings) {
      const batting = match.innings.length ? match.team2 : match.team1;
      const bowling = batting === match.team1 ? match.team2 : match.team1;
      begin(match, {
        strikerId: batting.players[0].id,
        nonStrikerId: batting.players[1].id,
        bowlerId: bowling.players[10].id,
      });
      for (const n of runs) {
        const current = match.innings.at(-1);
        if (match.status !== "LIVE") break;
        deliver(match, {
          strikerId: current.strikerId || batting.players[2].id,
          nonStrikerId: current.nonStrikerId || batting.players[2].id,
          bowlerId: current.bowlerId || bowling.players[9].id,
          runsOffBat: n === "W" ? 0 : n,
          extraType: "NONE",
          extraRuns: 0,
          wicket: n === "W",
          dismissalType: n === "W" ? "BOWLED" : null,
          playerOutId: n === "W" ? current.strikerId : null,
          commentary:
            n === 6 ? "Over long-on for six" : n === 4 ? "Driven through cover for four" : null,
        });
      }
    }
    matches.push(match);
  }
  const opening = [1, 0, 4, 2, "W", 1, 6, 0, 2, 1, 1, 4];
  game(0, 1, "University Ground, Tirupati", -3, [opening, [1, 0, 2, 1, 4, 1, 0, 1, 2, 0, 4, 2]]);
  game(2, 3, "Railway Ground, Vizag", -2, [opening, [4, 6, 2, 1, 4, 2, 4, 2]]);
  game(4, 5, "College Ground, Guntur", -1, [opening, opening]);
  game(0, 3, "University Ground, Tirupati", 0, [opening, [4, 1, 0, 2, 1, 4, 1]]);
  game(1, 4, "Beach Road Ground, Vizag", 1);
  game(2, 5, "District Ground, Kurnool", 2);
  return { teams, matches };
}

export function practiceApi(storage, personal = false) {
  const storageKey = personal ? "cricpulse.personal.v1" : "cricpulse.practice.v1";
  let state;
  function read() {
    const raw = storage?.getItem(storageKey);
    return raw
      ? JSON.parse(raw)
      : (state ?? (personal ? { teams: [], matches: [] } : sampleTournament()));
  }
  state = read();
  function change(action) {
    const next = structuredClone(read());
    const result = action(next);
    try {
      storage?.setItem(storageKey, JSON.stringify(next));
    } catch {
      throw new Error("Could not save the change. Check the available browser storage and try again.");
    }
    state = next;
    return structuredClone(result);
  }
  function find(list, id) {
    const item = list.find((item) => item.id === Number(id));
    if (!item) throw new Error("This entry is not in your practice tournament.");
    return item;
  }
  function score(id, expected, apply) {
    return matchView(update(id, (match, matches) => {
      const sequence = match.nextSequence ?? match.events.length + 1;
      if (expected != null && sequence !== expected)
        throw new Error("The score has changed. Refresh the score before continuing.");
      apply(match, matches);
      match.nextSequence = sequence + 1;
    }));
  }
  function update(id, fn) {
    return change((data) => {
      const match = find(data.matches, id);
      fn(match, data.matches);
      match.nextSequence ??= match.events.length + 1;
      return match;
    });
  }
  function register(id, players) {
    return change(({ teams, matches }) => {
      const team = find(teams, id);
      if (!players?.length || players.length > 50) throw new Error("Add between 1 and 50 players.");
      let nextId = Math.max(0, ...teams.flatMap(side => side.players.map(player => player.id)));
      for (const player of players) {
        const name = player.name?.trim();
        if (!name || name.length > 120 || !["BATTER", "BOWLER", "ALL_ROUNDER", "WICKET_KEEPER"].includes(player.role))
          throw new Error("Check each player’s name and role.");
        team.players.push({ name, id: ++nextId, role: player.role });
      }
      for (const match of matches.filter(item => item.status === "SCHEDULED")) {
        for (const key of ["team1", "team2", "tossWinner"])
          if (match[key]?.id === team.id) match[key] = structuredClone(team);
      }
      return team;
    });
  }
  return {
    async createCup(body) {
      change(({ teams, matches }) => {
        const draw = openingDraw(body, teams, matches);
        for (const item of draw) addFixture(matches, item);
      });
    },
    async advanceCup({ matchIds, venue, start, expected }) {
      change(({ matches }) => {
        const sources = matchIds.map((id) => find(matches, id));
        if (expected && sources.some((game, i) => expected[i] !== (game.nextSequence ?? game.events.length + 1)))
          throw new Error("A qualifying score has changed. Refresh the draw before scheduling.");
        const next = addFixture(matches, nextFixture(sources, venue, start, matches));
        for (const game of sources) game.advancedTo = next.id;
      });
    },
    async teams() {
      return structuredClone(read().teams);
    },
    async team(id) {
      return structuredClone(find(read().teams, id));
    },
    async matches() {
      return structuredClone(read().matches);
    },
    async match(id) {
      const match = find(read().matches, id);
      return matchView(structuredClone(match));
    },
    async standings() {
      const { teams, matches } = read();
      return standings(teams, matches);
    },
    async commentary(id, innings, over, before) {
      if (before != null && (!innings || over != null || !Number.isSafeInteger(before) || before < 1))
        throw new Error("Choose an innings and a positive delivery number to read earlier balls.");
      if (innings != null && ![1, 2].includes(innings)) throw new Error("Choose innings 1 or 2.");
      const { events, openers, oversPerInnings } = find(read().matches, id);
      if (over != null && (!innings || !Number.isInteger(over) || over < 1 || over > oversPerInnings))
        throw new Error("Choose an innings and an over within the match limit.");
      const split = openers[1]?.offset ?? events.length;
      const selected = innings === 1 ? events.slice(0, split) : innings === 2 ? events.slice(split) : events;
      const eligible = before == null ? selected : selected.filter(ball => ball.sequence < before);
      const page = over == null ? eligible.slice(-100) : eligible.filter(ball => ball.overNumber === over);
      return { events: structuredClone(page.reverse()), hasMore: Boolean(innings && over == null && eligible.length > 100) };
    },
    async createTeam(body) {
      return change(({ teams }) => {
        const name = body.name.trim();
        if (!name || !body.captain.trim()) throw new Error("Enter the team and captain names.");
        if (teams.some((team) => team.name.toLowerCase() === name.toLowerCase()))
          throw new Error("This team is already registered.");
        const team = { id: teams.length + 1, name, players: [],
          captain: body.captain.trim(), shortName: body.shortName?.trim() || null };
        teams.push(team);
        return team;
      });
    },
    async addPlayer(id, player) {
      return register(id, [player]).players.at(-1);
    },
    async addSquad(id, players) {
      return register(id, players);
    },
    async createMatch(body) {
      return change(({ teams, matches }) => {
        if (body.team1Id === body.team2Id) throw new Error("Choose different teams.");
        if (
          !Number.isInteger(body.oversPerInnings) ||
          body.oversPerInnings < 1 ||
          body.oversPerInnings > 50
        )
          throw new Error("Choose between 1 and 50 overs.");
        const venue = body.venue?.trim() || "";
        if (body.scheduledAt && !Number.isFinite(Date.parse(body.scheduledAt)))
          throw new Error("Enter a valid start time.");
        if (simultaneousFixture(matches, { ...body, venue }))
          throw new Error("A team or the ground is already booked for this start time.");
        const match = fixture(
          matches.length + 1,
          structuredClone(find(teams, body.team1Id)),
          structuredClone(find(teams, body.team2Id)),
          venue,
          body.oversPerInnings,
          body.scheduledAt,
        );
        matches.push(match);
        return match;
      });
    },
    async reschedule(id, body, expected) {
      return score(id, expected, (match, matches) => {
        if (match.status !== "SCHEDULED" || match.tossWinner || match.cupName)
          throw new Error("Only a league fixture awaiting the toss can be rescheduled.");
        const venue = body.venue.trim();
        if (!venue || !Number.isFinite(Date.parse(body.scheduledAt)))
          throw new Error("Enter the ground and start time.");
        const overs = body.oversPerInnings ?? match.oversPerInnings;
        if (!Number.isInteger(overs) || overs < 1 || overs > 50)
          throw new Error("Choose between 1 and 50 overs.");
        if (overs === match.oversPerInnings && venue === match.venue && Date.parse(body.scheduledAt) === Date.parse(match.scheduledAt))
          throw new Error("Change the ground, start time or number of overs.");
        const booking = { ...body, team1Id: match.team1.id, team2Id: match.team2.id };
        if (simultaneousFixture(matches.filter(other => other.id !== match.id), booking))
          throw new Error("A team or the ground is already booked for this start time.");
        match.oversPerInnings = overs;
        match.venue = venue;
        match.scheduledAt = body.scheduledAt;
      });
    },
    async recordWashout(id, expected) {
      return score(id, expected, match => {
        if (match.cupName || match.status !== "SCHEDULED")
          throw new Error("Only a league fixture awaiting play can be declared a washout.");
        match.status = "ABANDONED";
        match.result = "No result · Match abandoned before play";
      });
    },
    async saveToss(id, body, expected) {
      return score(id, expected, (m) => {
        if (m.status !== "SCHEDULED") throw new Error("The match has already started.");
        if (!["BAT", "BOWL"].includes(body.decision)) throw new Error("Choose whether to bat or bowl.");
        m.tossWinner = find([m.team1, m.team2], body.winnerTeamId);
        m.tossDecision = body.decision;
      });
    },
    async startMatch(id, body, expected) {
      return score(id, expected, (m) => begin(m, body));
    },
    async recordBall(id, body, expected) {
      return score(id, expected, (m) => deliver(m, { ...body, sequence: m.nextSequence ?? m.events.length + 1 }));
    },
    async undoLastBall(id, expected) {
      return score(id, expected, undo);
    },
  };
}
