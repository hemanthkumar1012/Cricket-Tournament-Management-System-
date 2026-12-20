import React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Trophy } from "lucide-react";
import { source } from "../lib/source";
import { useAuth } from "../context/AuthContext";
import { teamName } from "./fixtures";
import CricketBall from "./CricketBall";
import "./hero.css";

export default function Hero({ live, needsTeams }) {
  const { isAdmin } = useAuth();
  const match = live[0];
  const interval = match?.status === "INNINGS_BREAK";
  const card = interval
    ? match.innings?.[0]
    : match?.innings?.find((i) => i.number === match.currentInnings);
  const canScore = source.practice || isAdmin;
  const action = match
    ? (canScore ? "/scorer/" : "/matches/") + match.id
    : needsTeams
      ? "/teams"
      : "/fixtures";
  const label = match
    ? canScore
      ? "Continue scoring"
      : "Follow live"
    : needsTeams
      ? "Add teams"
      : "View fixtures";

  return (
    <section className="matchday-hero">
      <div className="matchday-copy">
        {card ? (
          <>
            <span className="matchday-kicker">
              {interval ? "Innings break" : source.practice ? "In play" : "Live"} · Match #
              {match.id}
            </span>
            <h1 className="featured-score">
              <span>{teamName(card.battingTeam)}</span>
              <em>
                {card.runs}/{card.wickets}
              </em>{" "}
              <small>{card.overs} ov</small>
            </h1>
            <p className="equation">
              {interval
                ? teamName(card.bowlingTeam) + " need " + (card.runs + 1) + " to win"
                : card.runsNeeded != null && card.ballsLeft != null
                  ? "Need " +
                    card.runsNeeded +
                    (card.runsNeeded === 1 ? " run" : " runs") +
                    " from " +
                    card.ballsLeft +
                    (card.ballsLeft === 1 ? " ball" : " balls")
                  : "Against " +
                    teamName(card.bowlingTeam) +
                    " · " +
                    match.oversPerInnings +
                    " overs"}
            </p>
          </>
        ) : (
          <>
            <span className="matchday-kicker">Tournament overview</span>
            <h1>
              {needsTeams ? "Build your" : "Matchday"} <em>{needsTeams ? "league" : "Central"}</em>
            </h1>
          </>
        )}
        <div className="hero-links">
          <Link to={action}>
            {label} <ArrowUpRight size={18} />
          </Link>
          {match && canScore ? (
            <Link to={"/matches/" + match.id}>Scorecard</Link>
          ) : (
            <Link to="/standings">
              <Trophy size={16} /> Points table
            </Link>
          )}
        </div>
      </div>
      <CricketBall />
    </section>
  );
}
