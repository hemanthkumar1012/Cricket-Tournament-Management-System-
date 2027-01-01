export function formatOvers(legalBalls) {
  const safeBalls = Math.max(0, Number(legalBalls) || 0);
  return Math.floor(safeBalls / 6) + "." + (safeBalls % 6);
}

export function formatRate(value) {
  const rate = Number(value);
  return Number.isFinite(rate) ? rate.toFixed(2) : "0.00";
}

export function formatBallLabel(ball) {
  if (ball.wicket) {
    const runs = (ball.runsOffBat ?? 0) + (ball.extraRuns ?? 0);
    return runs ? "W+" + runs : "W";
  }
  switch (ball.extraType) {
    case "WIDE": return ball.extraRuns > 1 ? "Wd+" + (ball.extraRuns - 1) : "Wd";
    case "NO_BALL": {
      const additional = (ball.runsOffBat ?? 0) + (ball.extraRuns ?? 1) - 1;
      return additional > 0 ? "Nb+" + additional : "Nb";
    }
    case "BYE": return "B" + ball.extraRuns;
    case "LEG_BYE": return "Lb" + ball.extraRuns;
    default: return String(ball.runsOffBat ?? 0);
  }
}

export function ballTone(label) {
  if (label === "W" || label.startsWith("W+")) return "wicket";
  if (label === "4") return "four";
  if (label === "6") return "six";
  if (label.startsWith("Wd") || label.startsWith("Nb") || label.startsWith("B") || label.startsWith("Lb")) return "extra";
  return "dot";
}

export function describeBall(event) {
  if (event.commentary && event.runsOffBat == null && event.extraRuns == null && !event.wicket) return event.commentary;
  const outcome = ballOutcome(event);
  return event.commentary ? outcome + " · " + event.commentary : outcome;
}

function ballOutcome(event) {
  if (event.wicket) {
    const dismissal = event.dismissalType?.toLowerCase().replaceAll("_", " ") || "out";
    const batter = event.playerOut || "Batter";
    const total = (event.runsOffBat ?? 0) + (event.extraRuns ?? 0);
    const type = event.extraType === "WIDE" ? "wide" : event.extraType === "NO_BALL" ? "no-ball" : "";
    const bye = event.extraType === "BYE" ? "bye" : event.extraType === "LEG_BYE" ? "leg bye" : "";
    if (bye && total) return batter + " " + dismissal + " · " + total + " " + bye + (total === 1 ? "" : "s");
    const detail = total ? " · " + total + (total === 1 ? " run" : " runs") : "";
    return batter + " " + dismissal + (type ? " on a " + type : "") + detail;
  }
  const runs = (event.runsOffBat ?? 0) + (event.extraRuns ?? 0);
  if (runs === 0) return "Dot ball";
  if (event.extraType === "NO_BALL" && event.runsOffBat > 0)
    return "No-ball · " + runs + " runs (" + event.runsOffBat + " off the bat)";
  const extras = { WIDE: "Wide", NO_BALL: "No-ball", BYE: "Byes", LEG_BYE: "Leg byes" };
  const type = extras[event.extraType];
  return (type ? type + " · " : "") + runs + (runs === 1 ? " run" : " runs");
}
