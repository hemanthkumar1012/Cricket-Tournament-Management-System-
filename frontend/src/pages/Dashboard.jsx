import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";

const teamName = (team) => team?.name || team?.teamName || "TBC";
const statusLabel = (status) => status === "INNINGS_BREAK" ? "Innings break" : status?.replaceAll("_", " ") || "Scheduled";

function FixtureCard({ match }) {
  const current = match.innings?.find((item) => item.number === match.currentInnings) || match.innings?.[match.innings.length - 1];
  return (
    <Link className="fixture-card" to={"/matches/" + match.id}>
      <div className="fixture-card-top"><span className={"status-badge " + (match.status === "LIVE" ? "is-live" : "")}>{match.status === "LIVE" ? <i /> : null}{statusLabel(match.status)}</span><span>#{match.id}</span></div>
      <div className="fixture-teams">
        <div><strong>{teamName(match.team1)}</strong><b>{match.status === "COMPLETED" ? (match.innings?.[0]?.runs ?? "—") : (current?.battingTeam?.id === match.team1?.id ? current.runs : "—")}</b></div>
        <span>VS</span>
        <div><strong>{teamName(match.team2)}</strong><b>{match.status === "COMPLETED" ? (match.innings?.[1]?.runs ?? "—") : (current?.battingTeam?.id === match.team2?.id ? current.runs : "—")}</b></div>
      </div>
      <div className="fixture-card-foot">{match.result || match.venue || "Open match centre"} <span>→</span></div>
    </Link>
  );
}

export default function Dashboard() {
  const [matches, setMatches] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([api.matches(), api.teams()])
      .then(([matchData, teamData]) => {
        if (!active) return;
        setMatches(Array.isArray(matchData) ? matchData : []);
        setTeams(Array.isArray(teamData) ? teamData : []);
      })
      .catch((err) => active && setError(err.message || "Unable to load tournament data"))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const live = useMemo(() => matches.filter((m) => m.status === "LIVE" || m.status === "INNINGS_BREAK"), [matches]);
  const upcoming = useMemo(() => matches.filter((m) => m.status === "SCHEDULED").slice(0, 4), [matches]);
  const results = useMemo(() => matches.filter((m) => m.status === "COMPLETED").slice(-3).reverse(), [matches]);
  const completed = matches.filter((m) => m.status === "COMPLETED").length;

  return (
    <div className="page-stack">
      <section className="welcome-panel">
        <div><span className="section-kicker">THE TOURNAMENT, AT A GLANCE</span><h2>Follow every over.<br /><em>Own every moment.</em></h2><p>Your tournament hub for live scores, fixtures, teams and standings — updated from the scorer’s desk.</p>
          <div className="welcome-actions"><Link className="button button-lime" to="/fixtures">Explore fixtures <span>↗</span></Link><Link className="button button-outline" to="/standings">View points table</Link></div>
        </div>
        <div className="welcome-art" aria-hidden="true"><div className="pitch-ring ring-one" /><div className="pitch-ring ring-two" /><div className="pitch-ball">●</div><span>PLAY<br />BOLD</span></div>
      </section>

      {error && <div className="notice notice-error">{error}</div>}
      <section className="metric-grid">
        <article className="metric-card"><span>REGISTERED TEAMS</span><strong>{loading ? "—" : teams.length}</strong><small>Ready for competition</small></article>
        <article className="metric-card"><span>MATCHES IN PLAY</span><strong>{loading ? "—" : live.length}</strong><small>Live or innings break</small></article>
        <article className="metric-card"><span>FIXTURES AHEAD</span><strong>{loading ? "—" : matches.filter((m) => m.status === "SCHEDULED").length}</strong><small>Upcoming matches</small></article>
        <article className="metric-card"><span>RESULTS PUBLISHED</span><strong>{loading ? "—" : completed}</strong><small>Completed matches</small></article>
      </section>

      <section className="content-section">
        <div className="section-heading"><div><span className="section-kicker">ON THE FIELD</span><h2>Live match centre</h2><p>Scorecards that move with every ball.</p></div><Link to="/fixtures" className="text-link">All fixtures ↗</Link></div>
        {loading ? <div className="empty-panel">Loading tournament fixtures…</div> : live.length ? <div className="fixture-grid">{live.map((match) => <FixtureCard key={match.id} match={match} />)}</div> : <div className="empty-panel"><strong>No match is live right now.</strong><span>When the scorer starts a match, its live score will appear here.</span></div>}
      </section>

      <section className="split-sections">
        <div className="content-section"><div className="section-heading"><div><span className="section-kicker">UP NEXT</span><h2>Upcoming fixtures</h2></div><Link to="/fixtures" className="text-link">View all ↗</Link></div>
          {upcoming.length ? <div className="compact-list">{upcoming.map((match) => <Link to={"/matches/" + match.id} key={match.id}><span className="list-date">#{match.id}</span><span><strong>{teamName(match.team1)} <small>vs</small> {teamName(match.team2)}</strong><small>{match.venue || "Venue to be confirmed"}</small></span><b>→</b></Link>)}</div> : <div className="empty-panel">No upcoming fixtures.</div>}
        </div>
        <div className="content-section"><div className="section-heading"><div><span className="section-kicker">FINAL SCORES</span><h2>Recent results</h2></div><Link to="/standings" className="text-link">Standings ↗</Link></div>
          {results.length ? <div className="compact-list">{results.map((match) => <Link to={"/matches/" + match.id} key={match.id}><span className="list-date">#{match.id}</span><span><strong>{teamName(match.team1)} vs {teamName(match.team2)}</strong><small>{match.result || "Result published"}</small></span><b>→</b></Link>)}</div> : <div className="empty-panel">Completed results will appear here.</div>}
        </div>
      </section>
    </div>
  );
}
