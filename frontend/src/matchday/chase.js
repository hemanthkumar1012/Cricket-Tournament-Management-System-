import { teamName } from "./fixtures";

export function chaseSummary(match) {
  if (match.status !== "LIVE") return null;
  const innings = match.innings?.find((item) => item.number === match.currentInnings);
  if (!innings) return null;
  const { runsNeeded, ballsLeft, battingTeam } = innings;
  if (
    !Number.isInteger(runsNeeded) ||
    !Number.isInteger(ballsLeft) ||
    runsNeeded <= 0 ||
    ballsLeft <= 0
  )
    return null;

  const requiredRate = ((runsNeeded * 6) / ballsLeft).toFixed(2);
  const unit = ballsLeft === 1 ? "ball" : "balls";
  return (
    teamName(battingTeam) +
    " need " +
    runsNeeded +
    " off " +
    ballsLeft +
    " " +
    unit +
    " · Required rate " +
    requiredRate
  );
}
