import { roundName } from "../cup/draw";
import { chaseSummary } from "./chase";
import React from "react";
import { Link } from "react-router-dom";
import { Bookmark, ChevronRight } from "lucide-react";
import { isLive, scoreFor, startTime, teamName } from "./fixtures";

function statusText(match) {
  if (match.status === "INNINGS_BREAK") return "Break";
  if (match.status === "LIVE") return "Live";
  if (match.status === "ABANDONED") return "No result";
  if (match.status === "COMPLETED") return "Final";
  const time = startTime(match);
  return time === null
    ? "Upcoming"
    : new Date(time).toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      });
}

function Side({ team, match }) {
  const score = scoreFor(match, team);
  return (
    <div className="match-side">
      <span className="side-mark">
        {(team?.shortName || teamName(team)).slice(0, 2).toUpperCase()}
      </span>
      <strong>{teamName(team)}</strong>
      {score && (
        <b>
          {score.runs}/{score.wickets ?? 0}
          {score.overs != null && <small> ({score.overs} ov)</small>}
        </b>
      )}
    </div>
  );
}

export default function MatchRow({ match, saved, onToggle }) {
  return (
    <article className="board-match">
      <Link to={"/matches/" + match.id}>
        <div className="match-info">
          <span data-live={isLive(match)}>{statusText(match)}</span>
          <span>Match #{match.id}</span>
          {match.oversPerInnings && <span>{match.oversPerInnings} {match.oversPerInnings === 1 ? "over" : "overs"}</span>}
          {match.cupName && <span>{match.cupName} · {roundName(match.cupSlot)}
            {match.cupAttempt > 1 && " · Replay " + (match.cupAttempt - 1)}</span>}
        </div>
        <Side team={match.team1} match={match} />
        <Side team={match.team2} match={match} />
        {match.venue && (match.result || match.tossWinner || chaseSummary(match)) &&
          <p className="board-ground">{match.venue}</p>}
        <div className="match-caption">
          {match.status === "SCHEDULED" && match.tossWinner
            ? teamName(match.tossWinner) + " chose to " + (match.tossDecision === "BAT" ? "bat" : "bowl") + " first"
            : chaseSummary(match) || match.result || (match.tossWinner ? "View scorecard" : match.venue) || "Match centre"}{" "}
          <ChevronRight size={16} />
        </div>
      </Link>
      <button
        type="button"
        aria-pressed={saved}
        aria-label={"Save match " + match.id}
        onClick={() => onToggle(match.id)}
      >
        <Bookmark size={18} fill={saved ? "currentColor" : "none"} />
      </button>
    </article>
  );
}
