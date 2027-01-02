import { formatBallLabel, formatOvers } from "../lib/scoreFormat";

const rate = (runs, balls) => (balls ? (runs * 6) / balls : 0);
const requirePlayer = (team, id) => {
  const player = team.players.find((p) => p.id === id);
  if (!player) throw new Error("Choose a player from " + team.name + ".");
  return player;
};

export function startInnings(match, selection) {
  const { strikerId, nonStrikerId, bowlerId } = selection;
  if (!match.tossWinner || !["SCHEDULED", "INNINGS_BREAK"].includes(match.status))
    throw new Error("Check the toss and innings before starting.");
  const first = match.innings[0];
  const other = (team) => (team.id === match.team1.id ? match.team2 : match.team1);
  const battingTeam = first
    ? first.bowlingTeam
    : match.tossDecision === "BAT"
      ? match.tossWinner
      : other(match.tossWinner);
  const bowlingTeam = other(battingTeam);
  if (Math.min(battingTeam.players.length, bowlingTeam.players.length) < 2)
    throw new Error("Add at least two players to each team under Teams.");
  if (strikerId === nonStrikerId) throw new Error("Choose two different batters.");
  const innings = {
    number: first ? 2 : 1,
    battingTeam,
    bowlingTeam,
    target: first ? first.runs + 1 : null,
    strikerId,
    nonStrikerId,
    bowlerId,
    striker: requirePlayer(battingTeam, strikerId).name,
    nonStriker: requirePlayer(battingTeam, nonStrikerId).name,
    bowler: requirePlayer(bowlingTeam, bowlerId).name,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    overs: "0.0",
    extras: 0,
    completed: false,
    currentRunRate: 0,
    partnershipRuns: 0,
    partnershipBalls: 0,
    battingCard: [],
    bowlingCard: [],
    fallOfWickets: [],
    lastBalls: [],
    wicketLimit: Math.min(10, battingTeam.players.length - 1),
    overCost: 0,
    extrasByType: {},
    overScores: [],
  };
  for (const id of [strikerId, nonStrikerId]) batter(innings, id);
  updateChase(innings, match.oversPerInnings * 6);
  match.innings[innings.number - 1] = innings;
  match.currentInnings = innings.number;
  match.status = "LIVE";
}

function batter(innings, id) {
  let line = innings.battingCard.find((row) => row.playerId === id);
  if (!line) {
    line = {
      playerId: id,
      player: requirePlayer(innings.battingTeam, id).name,
      runs: 0,
      balls: 0,
      singles: 0,
      twos: 0,
      threes: 0,
      fours: 0,
      sixes: 0,
      dotsFaced: 0,
      howOut: "not out",
      onStrike: id === innings.strikerId,
      strikeRate: 0,
    };
    innings.battingCard.push(line);
  }
  if (line.howOut !== "not out") throw new Error("Choose a batter who is yet to bat.");
  return line;
}

function updateChase(innings, quota) {
  if (!innings.target) return;
  innings.ballsLeft = quota - innings.legalBalls;
  innings.runsNeeded = innings.completed ? null : Math.max(0, innings.target - innings.runs);
  innings.requiredRunRate = innings.completed ? null : rate(innings.runsNeeded, innings.ballsLeft);
}

export function deliver(match, ball) {
  const inn = match.innings.at(-1);
  if (match.status !== "LIVE" || !inn || inn.completed) throw new Error("Start the innings first.");
  const {
    strikerId,
    nonStrikerId,
    bowlerId,
    extraType,
    extraRuns,
    runsOffBat,
    wicket,
    playerOutId,
    dismissalType,
  } = ball;
  if (!Number.isInteger(runsOffBat) || runsOffBat < 0 || runsOffBat > 6 ||
      !Number.isInteger(extraRuns) || extraRuns < 0 || extraRuns > 100)
    throw new Error("Check the runs and extras before scoring.");
  if (!["NONE", "WIDE", "NO_BALL", "BYE", "LEG_BYE"].includes(extraType) ||
      (extraType === "NONE") !== (extraRuns === 0) ||
      (extraType === "NO_BALL" && runsOffBat && extraRuns > 1) ||
      (runsOffBat && !["NONE", "NO_BALL"].includes(extraType)))
    throw new Error("The runs and extras do not match the delivery.");
  if (wicket && dismissalType !== "RUN_OUT" &&
      (runsOffBat || (extraType !== "NONE" &&
       !(extraType === "WIDE" && extraRuns === 1 && ["STUMPED", "HIT_WICKET"].includes(dismissalType)))))
    throw new Error("Check the dismissal and completed runs.");
  if (wicket && !["BOWLED", "CAUGHT", "LBW", "RUN_OUT", "STUMPED", "HIT_WICKET"].includes(dismissalType))
    throw new Error("Choose a valid dismissal.");
  if (wicket ? !dismissalType : dismissalType != null || playerOutId != null)
    throw new Error("Check the dismissal details.");
  if (
    strikerId === nonStrikerId ||
    (inn.strikerId && strikerId !== inn.strikerId) ||
    (inn.nonStrikerId && nonStrikerId !== inn.nonStrikerId)
  )
    throw new Error("Check both batters before scoring.");
  if (inn.bowlerId && bowlerId !== inn.bowlerId)
    throw new Error("The same bowler must finish this over.");
  if (!inn.bowlerId && bowlerId === inn.previousBowler)
    throw new Error("Choose another bowler for this over.");
  if (
    wicket &&
    playerOutId !== strikerId &&
    !(dismissalType === "RUN_OUT" && playerOutId === nonStrikerId)
  )
    throw new Error("Only a run-out can dismiss the non-striker.");
  if (wicket && inn.target != null && inn.runs + runsOffBat + extraRuns >= inn.target)
    throw new Error("The winning run ends the match. Record the runs without a wicket.");
  const bowler = requirePlayer(inn.bowlingTeam, bowlerId);
  const striker = batter(inn, strikerId);
  const partner = batter(inn, nonStrikerId);
  let line = inn.bowlingCard.find((row) => row.playerId === bowlerId);
  if (!line) {
    line = {
      playerId: bowlerId,
      player: bowler.name,
      legalBalls: 0,
      maidens: 0,
      dotBalls: 0,
      boundaryRuns: 0,
      wideRuns: 0,
      noBallExtras: 0,
      wides: 0,
      noBalls: 0,
      runs: 0,
      wickets: 0,
    };
    inn.bowlingCard.push(line);
  }
  const legal = !["WIDE", "NO_BALL"].includes(extraType);
  const total = runsOffBat + extraRuns;
  const charged = ["BYE", "LEG_BYE"].includes(extraType) ? 0 : total;
  const event = {
    ...ball,
    sequence: ball.sequence ?? match.nextSequence ?? match.events.length + 1,
    overNumber: Math.floor(inn.legalBalls / 6) + 1,
    ballInOver: (inn.legalBalls % 6) + 1,
    striker: striker.player,
    nonStriker: partner.player,
    bowler: bowler.name,
    label: formatBallLabel(ball),
    createdAt: ball.createdAt ?? new Date().toISOString(),
  };
  match.events.push(event);
  if (inn.overScores) {
    if (inn.overScores.at(-1)?.number !== event.overNumber)
      inn.overScores.push({
        number: event.overNumber, runs: 0, wickets: 0, legalBalls: 0, extras: 0,
        bowler: event.bowler, dots: 0, boundaries: 0, conceded: 0,
      });
    const over = inn.overScores.at(-1);
    over.runs += total;
    if (over.conceded != null) over.conceded += charged;
    if (over.dots != null) over.dots += Number(legal && total === 0);
    if (over.boundaries != null) over.boundaries += Number([4, 6].includes(runsOffBat));
    if (over.extras != null) over.extras += extraRuns;
    over.legalBalls += Number(legal);
    over.wickets += Number(wicket);
  }
  inn.lastBalls = [...inn.lastBalls, event.label].slice(-12);
  inn.runs += total;
  inn.extras += extraRuns;
  if (extraRuns && inn.extrasByType)
    inn.extrasByType[extraType] = (inn.extrasByType[extraType] || 0) + extraRuns;
  inn.legalBalls += Number(legal);
  inn.overs = formatOvers(inn.legalBalls);
  inn.currentRunRate = rate(inn.runs, inn.legalBalls);
  inn.partnershipRuns += total;
  inn.partnershipBalls += Number(legal);
  striker.runs += runsOffBat;
  striker.balls += Number(legal);
  if (legal && !total && striker.dotsFaced != null) striker.dotsFaced++;
  if (striker.singles != null) {
    striker.singles += Number(runsOffBat === 1);
    striker.twos += Number(runsOffBat === 2);
    striker.threes += Number(runsOffBat === 3);
  }
  striker.fours += Number(runsOffBat === 4);
  striker.sixes += Number(runsOffBat === 6);
  striker.strikeRate = striker.balls ? (striker.runs * 100) / striker.balls : 0;
  line.legalBalls += Number(legal);
  if (line.dotBalls != null) {
    line.dotBalls += Number(legal && total === 0);
    if (line.wideRuns != null && extraType === "WIDE") line.wideRuns += extraRuns;
    if (line.noBallExtras != null && extraType === "NO_BALL") line.noBallExtras += extraRuns;
    line.wides += Number(extraType === "WIDE");
    line.noBalls += Number(extraType === "NO_BALL");
  }
  line.overs = formatOvers(line.legalBalls);
  if (line.boundaryRuns != null && [4, 6].includes(runsOffBat)) line.boundaryRuns += runsOffBat;
  line.runs += charged;
  line.economy = rate(line.runs, line.legalBalls);
  inn.overCost += charged;
  const overEnd = legal && inn.legalBalls % 6 === 0;
  if (overEnd) {
    if (!inn.overCost) line.maidens++;
    inn.overCost = 0;
    inn.previousBowler = bowlerId;
  }
  inn.bowlerId = overEnd ? null : bowlerId;
  inn.bowler = overEnd ? null : bowler.name;
  if (wicket) {
    const out = playerOutId === strikerId ? striker : partner;
    const dismissals = {
      BOWLED: "b ", CAUGHT: "c · b ", LBW: "lbw b ", STUMPED: "st · b ", HIT_WICKET: "hit wicket b ",
    };
    out.howOut = dismissalType === "RUN_OUT" ? "run out" : dismissals[dismissalType] + bowler.name;
    event.playerOut = out.player;
    if (dismissalType !== "RUN_OUT") line.wickets++;
    inn.wickets++;
    inn.fallOfWickets.push({
      wicket: inn.wickets,
      score: inn.runs,
      overs: inn.overs,
      batter: out.player,
      sequence: event.sequence,
      overNumber: event.overNumber,
    });
    inn.partnershipBalls = inn.partnershipRuns = 0;
  }
  // The automatic penalty on a wide or no-ball does not change ends.
  const swap = Boolean((total - Number(!legal)) % 2) !== overEnd;
  const [next, other] = swap ? [partner, striker] : [striker, partner];
  inn.strikerId = next.howOut === "not out" ? next.playerId : null;
  inn.nonStrikerId = other.howOut === "not out" ? other.playerId : null;
  inn.striker = inn.strikerId ? next.player : null;
  inn.nonStriker = inn.nonStrikerId ? other.player : null;
  const quota = match.oversPerInnings * 6;
  inn.completed =
    inn.legalBalls >= quota ||
    inn.wickets >= inn.wicketLimit ||
    (inn.target !== null && inn.runs >= inn.target);
  for (const row of inn.battingCard)
    row.onStrike = !inn.completed && row.playerId === inn.strikerId;
  updateChase(inn, quota);
  if (!inn.completed) return;
  if (inn.number === 1) {
    match.status = "INNINGS_BREAK";
    match.currentInnings = 2;
    match.innings.push({
      number: 2,
      battingTeam: inn.bowlingTeam,
      bowlingTeam: inn.battingTeam,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      overs: "0.0",
      extras: 0,
      target: inn.runs + 1,
      runsNeeded: inn.runs + 1,
      ballsLeft: quota,
      partnershipRuns: 0,
      partnershipBalls: 0,
      lastBalls: [],
      battingCard: [],
      bowlingCard: [],
      fallOfWickets: [],
    });
    return;
  }
  match.status = "COMPLETED";
  const margin = inn.runs - match.innings[0].runs;
  match.winner = margin === 0 ? null : margin > 0 ? inn.battingTeam : inn.bowlingTeam;
  const amount = margin > 0 ? inn.wicketLimit - inn.wickets : -margin;
  const unit = margin > 0 ? "wicket" : "run";
  match.result =
    margin === 0
      ? "Match tied"
      : match.winner.name + " won by " + amount + " " + unit + (amount === 1 ? "" : "s");
}
