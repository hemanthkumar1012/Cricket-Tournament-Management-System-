import React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Trophy } from "lucide-react";
import CricketBall from "./CricketBall";
import "./hero.css";

export default function Hero({ live }) {
  const featured = live.length === 1 ? live[0] : null;
  return (
    <section className="matchday-hero">
      <div className="matchday-copy">
        <span className="matchday-kicker">Tournament overview</span>
        <h1>
          Matchday <em>Central</em>
        </h1>
        <div className="hero-links">
          <Link to={featured ? "/matches/" + featured.id : "/fixtures"}>
            {featured ? "Follow live" : "View fixtures"} <ArrowUpRight size={18} />
          </Link>
          <Link to="/standings">
            <Trophy size={16} /> Points table
          </Link>
        </div>
      </div>
      <CricketBall />
    </section>
  );
}
