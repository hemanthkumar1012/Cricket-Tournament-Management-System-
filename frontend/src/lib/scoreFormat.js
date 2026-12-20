export function formatOvers(legalBalls) {
  const safeBalls = Math.max(0, Number(legalBalls) || 0);
  return Math.floor(safeBalls / 6) + "." + (safeBalls % 6);
}

export function formatRate(value) {
  const rate = Number(value);
  return Number.isFinite(rate) ? rate.toFixed(2) : "0.00";
}

export function formatBallLabel(ball) {
  if (ball.wicket) return "W";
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
  if (label === "W") return "wicket";
  if (label === "4") return "four";
  if (label === "6") return "six";
  if (label.startsWith("Wd") || label.startsWith("Nb") || label.startsWith("B") || label.startsWith("Lb")) return "extra";
  return "dot";
}
