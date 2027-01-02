import { matchingDeliveries, deliveryFilters, deliveryCount } from "../matchday/commentary";
import { acceptUpdate } from "../matchday/updates";
import useSavedMatches from "../matchday/useSavedMatches";
import { downloadScorebook } from "../matchday/scorebook";
import CopyScore from "./CopyScore";
import RunBreakdown from "./RunBreakdown";
import Partnerships from "./Partnerships";
import { overMilestones, deliveryScores, overSeries, compareOvers, recentOvers } from "../matchday/overSeries";
import { source } from "../lib/source";
import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import "./scorecard.css";
import { api } from "../lib/api";
import { ballTone, describeBall, formatOvers, formatRate } from "../lib/scoreFormat";
import { useAuth } from "../context/AuthContext";

const teamName = (team) => team?.name || "TBC";

function focusOverReview() {
  const picker = document.getElementById("review-over");
  picker?.focus({ preventScroll: true });
  picker?.scrollIntoView({ behavior: "instant", block: "center" });
}

function BallChips({ balls }) {
  if (!balls?.length) return <span className="muted-copy">No deliveries recorded yet.</span>;
  return <div className="ball-chips">{balls.map((label, index) => <span key={index} className={"ball-chip " + ballTone(label)}>{label}</span>)}</div>;
}

export default function MatchCentre() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  return <MatchView key={id} id={id} isAdmin={isAdmin} />;
}

function MatchView({ id, isAdmin }) {
  const { saved, toggle, temporary } = useSavedMatches();
  const [reload, setReload] = useState(0);
  const [match, setMatch] = useState(null);
  const [dismissalBall, setDismissalBall] = useState(null);
  const [overFilter, setOverFilter] = useState("");
  const [showAllFilters, setShowAllFilters] = useState(false);
  const [partner, setPartner] = useState("");
  const [facing, setFacing] = useState("");
  const [bowler, setBowler] = useState("");
  const [query, setQuery] = useState("");
  const [span, setSpan] = useState(5);
  const [cumulative, setCumulative] = useState(false);
  const [filter, setFilter] = useState("All");
  const [pages, setPages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [commentary, setCommentary] = useState([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState(false);
  const [oldestFirst, setOldestFirst] = useState(false);
  const [retry, setRetry] = useState(0);
  const [params, setParams] = useSearchParams();
  const requested = Number(params.get("innings"));
  const pinnedInnings = match?.innings?.some(item => item.number === requested) ? requested : null;
  const setPinnedInnings = number => {
    const next = new URLSearchParams(params);
    next.delete("over");
    if (number) next.set("innings", String(number));
    else next.delete("innings");
    setParams(next, { replace: true });
  };
  const selectedInnings = match?.status === "INNINGS_BREAK" ? 1 : pinnedInnings ?? match?.currentInnings;
  const [connection, setConnection] = useState("Connecting");
  const [error, setError] = useState("");

  useEffect(() => {
    setPartner(""); setFacing(""); setBowler("");
    setFilter("All");
    setConnection("Connecting");
    setError("");
    let active = true;
    let revision = 0;
    let latest;
    const apply = data => {
      latest = acceptUpdate(latest, data);
      setMatch(previous => acceptUpdate(previous, latest));
      setError("");
    };
    let failures = 0;
    let poller = null;
    let pending = false;
    let stream;
    const load = async () => {
      if (pending || (poller && document.hidden)) return;
      pending = true;
      const request = ++revision;
      try {
        const matchData = await api.match(id);
        if (!active || request !== revision) return;
        apply(matchData);
      } catch (err) { if (active && request === revision) setError(err.message || "Unable to load this match"); }
      finally { pending = false; }
    };
    const poll = () => {
      if (poller) return;
      stream?.close();
      setConnection("Checking every 5 seconds");
      poller = window.setInterval(load, 5000);
      document.addEventListener("visibilitychange", load);
    };
    load();
    if(source.practice){
      setConnection("Local scores");
      window.addEventListener("storage",load);
      return ()=>{active=false;window.removeEventListener("storage",load)};
    }
    if (!window.EventSource) {
      poll();
      return () => { active = false; clearInterval(poller); document.removeEventListener("visibilitychange", load); };
    }
    stream = new EventSource(api.matchStreamUrl(id));
    stream.onopen = () => { if (active) { failures = 0; setConnection("Connected"); } };
    const eventNames = ["snapshot", "ball", "wicket", "over_complete", "innings_complete", "match_complete", "undo"];
    const onUpdate = (event) => {
      if (!active) return;
      try {
        const updated = JSON.parse(event.data);
        if (String(updated?.id) !== id || !Array.isArray(updated.innings)) throw new Error();
        if (active) {
          revision++;
          apply(updated);
          setConnection("Connected");
        }

      } catch (err) {
        setError("Could not read the live score. Checking the match again.");
        load();
      }
    };
    eventNames.forEach((name) => stream.addEventListener(name, onUpdate));
    stream.onerror = () => {
      if (!active) return;
      failures += 1;
      setConnection(failures >= 3 ? "Checking every 5 seconds" : "Reconnecting");
      if (failures >= 3) poll();
    };
    return () => {
      active = false;
      stream?.close();
      if (poller) window.clearInterval(poller);
      document.removeEventListener("visibilitychange", load);
    };
  }, [id, reload]);

  const current = useMemo(() => {
    if (!match?.innings?.length) return null;
    return match.innings.find((item) => item.number === selectedInnings)
      || match.innings.find((item) => item.number === match.currentInnings)
      || match.innings[match.innings.length - 1];
  }, [match, selectedInnings]);

  useEffect(() => {
    if (dismissalBall && filter === "Wickets") {
      document.querySelector(".selected-wicket")?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [commentary, dismissalBall, filter]);
  const requestedOver = params.get("over");
  const over = current?.overScores?.some(item => String(item.number) === requestedOver) ? requestedOver : "";
  const setOver = (value, sequence = null) => {
    setDismissalBall(sequence);
    const next = new URLSearchParams(params);
    if (value) {
      next.set("innings", String(current.number));
      next.set("over", String(value));
    } else {
      next.delete("over");
    }
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if (match && requestedOver && !over) {
      const next = new URLSearchParams(params);
      next.delete("over");
      setParams(next, { replace: true });
    }
  }, [match, requestedOver, over, params, setParams]);

  useEffect(() => {
    if (!current || String(match.id) !== id) return;
    let active = true;
    setFeedLoading(true);
    setFeedError(false);
    api.commentary(id, current.number, over ? Number(over) : undefined, pages.at(-1))
      .then(feed => {
        if (!active) return;
        if (pages.length && !feed.events.length) {
          setPages([]);
          return;
        }
        setCommentary(feed.events);
        setHasMore(Boolean(feed.hasMore));
      })
      .catch(() => { if (active) setFeedError(true); })
      .finally(() => { if (active) setFeedLoading(false); });
    return () => { active = false; };
  }, [id, current?.number, match?.nextSequence, retry, over, pages]);

  useEffect(() => { setPages(previous => previous.length ? [] : previous); }, [current?.number, over]);
  useEffect(() => {
    if (!current) return;
    if (partner && !current.battingCard.some(line => String(line.playerId) === partner)) setPartner("");
    if (facing && !current.battingCard.some(line => String(line.playerId) === facing)) setFacing("");
    if (bowler && !current.bowlingCard.some(line => String(line.playerId) === bowler)) setBowler("");
  }, [current, partner, facing, bowler]);
  useEffect(() => { setCommentary([]); setHasMore(false); }, [over, pages]);

  useEffect(() => { setQuery(""); setPartner(""); setFacing(""); setBowler(""); setFilter("All"); setOverFilter(""); setCommentary([]); }, [id, current?.number]);

  if (!match && !error) return <div className="empty-panel">Opening match centre…</div>;
  if (!match) return <div className="page-stack"><div className="notice notice-error" role="alert">{error}
    <button className="button button-soft" onClick={() => setReload(n => n + 1)}>Retry</button>
  </div><Link to="/fixtures" className="text-link">← Back to fixtures</Link></div>;

  function reviewOver(number) {
    setQuery("");
    setPartner("");
    setFacing("");
    setBowler("");
    setFilter("All");
    setOver(number);
    focusOverReview();
  }

  function reviewPlayer(line, batting) {
    setQuery("");
    setPartner("");
    setFacing(batting ? String(line.playerId) : "");
    setBowler(batting ? "" : String(line.playerId));
    setFilter("All");
    setPages([]);
    setOver("");
    focusOverReview();
  }

  function reviewWicket(wicket) {
    setQuery("");
    setPartner(""); setFacing("");
    setBowler("");
    setFilter("Wickets");
    setOver(wicket.overNumber, wicket.sequence ?? null);
    focusOverReview();
  }

  const selection = matchingDeliveries(commentary, { partner, facing, bowler, query, over, filter: "All" });
  const highlights = matchingDeliveries(selection, { query: "", filter });
  if (oldestFirst) highlights.reverse();
  const matchupBalls = selection.length - deliveryCount(selection, "Wides and no-balls");
  const matchupRuns = selection.reduce((sum, ball) => sum + ball.runsOffBat, 0);
  const selectedBalls = highlights.filter(ball => !["WIDE", "NO_BALL"].includes(ball.extraType)).length;
  const reviewed = current?.overScores?.find(item => String(item.number) === over);
  const chart = overSeries(current?.overScores || [], cumulative);
  const comparison = compareOvers(match.innings?.[0]?.overScores, match.innings?.[1]?.overScores);
  const recent = recentOvers(current?.overScores || [], span);
  const atOver = reviewed && overSeries(current.overScores, true).find(item => item.number === reviewed.number);
  const scores = deliveryScores(commentary, !feedLoading && !feedError && atOver, reviewed);
  const ballsAtReview = reviewed && (reviewed.number - 1) * 6 + reviewed.legalBalls;
  const remainingAtReview = match.oversPerInnings * 6 - ballsAtReview;
  const bestOver = Math.max(0, ...(current?.overScores || []).map(item => item.runs));
  const overFilters = [
    ["Highest scoring overs only", row => row.runs === bestOver],
    ["Wicket overs only", row => row.wickets > 0],
    ["Maiden overs only", row => row.legalBalls === 6 && row.conceded === 0],
    ["Scoreless overs only", row => row.runs === 0 && row.legalBalls === 6],
    ["Overs with extras", row => row.extras > 0],
    ["Overs with boundaries", row => row.boundaries > 0],
    ["Three or more dots", row => row.dots >= 3],
  ].filter(([, test]) => current?.overScores?.some(test));
  const [activeFilter, keepOver] = overFilters.find(([label]) => label === overFilter) || [];
  const peak = Math.max(1, ...chart.map(over => over.runs));
  const isLive = match.status === "LIVE";
  const demoReplay = (match.venue || "").includes("Demo Replay");
  return (
    <div className="page-stack match-centre">
      {match.cupName && <Link className="cup-back" to={"/cup?name="+encodeURIComponent(match.cupName)}>← {match.cupName} · View draw</Link>}
      <div className="page-intro"><div><span className="section-kicker">MATCH CENTRE / MATCH #{match.id}</span><h2>{teamName(match.team1)} <span className="versus-inline">vs</span> {teamName(match.team2)}</h2><p>{match.venue || "Venue to be confirmed"}{match.scheduledAt ? " · " + new Date(match.scheduledAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : ""}</p></div>
        <div className="match-status-stack"><span className={"status-badge " + (isLive ? "is-live" : "")}>{isLive ? <i /> : null}{match.status?.replaceAll("_", " ")}</span><span className={"connection-pill " + (connection.startsWith("Checking") ? "is-offline" : "")}><i /> {connection}</span></div>
      </div>
      {demoReplay && <div className="demo-label"><span>DEMO REPLAY</span> This match is being scored automatically for the live product demo.</div>}
      {error && <div className="notice notice-error" role="alert">
        {error} <button className="button button-soft" onClick={() => setReload(n => n + 1)}>Reconnect</button>
      </div>}

      {match.advancedTo && <Link className="button button-soft" to={"/matches/" + match.advancedTo}>
        Follow the draw · Match #{match.advancedTo}
      </Link>}
      {match.tossWinner && <p className="toss-summary">{teamName(match.tossWinner)} won the toss and chose to {match.tossDecision === "BAT" ? "bat" : "bowl"} first.</p>}
      <section className="score-hero" aria-live="polite" aria-atomic="true">
        <div className="score-hero-top"><span>{current ? "INNINGS " + current.number : "MATCH SUMMARY"}</span><span>{["ABANDONED", "COMPLETED"].includes(match.status) ? "RESULT" : isLive && selectedInnings !== match.currentInnings ? "EARLIER INNINGS" : isLive ? "BALL-BY-BALL" : match.status === "INNINGS_BREAK" ? "INNINGS BREAK" : "FIXTURE"}</span></div>
        {current ? <div className="score-main">
          <div><span className="score-team">{teamName(current.battingTeam)}</span><strong>{current.runs}<small>/{current.wickets}</small></strong><span className="score-overs">({current.overs} overs)</span></div>
          <div className="score-metrics">
            <span><small>CRR</small><b>{current.legalBalls ? formatRate(current.currentRunRate) : "—"}</b></span>
            <span><small>RRR</small><b>{current.requiredRunRate == null ? "—" : formatRate(current.requiredRunRate)}</b></span>
            <span><small>TARGET</small><b>{current.target ?? "—"}</b></span>
            <span><small>NEED</small><b>{current.completed || current.runsNeeded == null ? "—" : current.runsNeeded + " off " + current.ballsLeft}</b></span>
          </div>
        </div> : <div className="score-placeholder"><strong>{teamName(match.team1)} vs {teamName(match.team2)}</strong>{match.status !== "ABANDONED" && <span>Live score will appear when the scorer starts the innings.</span>}</div>}
        {current?.wicketLimit > 0 && current.wickets === current.wicketLimit &&
          <p>All out · {current.wicketLimit} {current.wicketLimit === 1 ? "wicket" : "wickets"} in this innings</p>}
        {match.result && <div className="result-banner">{match.result}</div>}
        {isAdmin && match.status !== "COMPLETED" && match.status !== "ABANDONED" && <Link className="button button-lime" to={"/scorer/" + match.id}>Open scorer console →</Link>}
      </section>

      {isLive && selectedInnings !== match.currentInnings && (
        <button className="button button-dark" onClick={() => setPinnedInnings(null)}>
          Return to the live innings · {teamName(match.innings.at(-1).battingTeam)} {match.innings.at(-1).runs}/{match.innings.at(-1).wickets}
        </button>
      )}
      {match.status === "INNINGS_BREAK" && <p className="notice notice-success" role="status">
        Innings break · {teamName(match.team1.id === current?.battingTeam.id ? match.team2 : match.team1)} need {current?.runs + 1} to win.
      </p>}
      {match.status !== "INNINGS_BREAK" && match.innings?.length > 0 && <div className="innings-tabs">{match.innings.map((inning) => <button key={inning.number} className={selectedInnings === inning.number ? "active" : ""} aria-pressed={selectedInnings === inning.number} onClick={() => setPinnedInnings(inning.number === match.currentInnings ? null : inning.number)}>Innings {inning.number} · {inning.runs}/{inning.wickets}</button>)}</div>}

      <div className="print-innings">
        <button className="button button-soft" aria-pressed={saved.includes(match.id)}
          onClick={() => toggle(match.id)}>{saved.includes(match.id) ? "Remove from saved matches" : "Save match"}</button>
        {temporary && <span role="status">This selection is available only on this page.</span>}
        <CopyScore key={match.id + "-" + match.nextSequence} match={match} />
        {current && <button className="button button-soft" onClick={() => downloadScorebook(match)}>
          Download scorecard
        </button>}
        {current && <button className="button button-soft" onClick={()=>window.print()}>Print innings {current.number} scorecard</button>}
      </div>
      {comparison.length > 0 && <details className="over-chart comparison">
        <summary>Compare scores after each completed over</summary>
        <p>Chase shows the second side’s lead (+) or deficit (−) in runs.</p>
        <p>After over {comparison.at(-1).number} · {comparison.at(-1).second.wickets === comparison.at(-1).first.wickets
          ? "Both sides had lost the same number of wickets"
          : "Chasing side had lost " + Math.abs(comparison.at(-1).second.wickets - comparison.at(-1).first.wickets)
            + (comparison.at(-1).second.wickets > comparison.at(-1).first.wickets ? " more" : " fewer")
            + (Math.abs(comparison.at(-1).second.wickets - comparison.at(-1).first.wickets) === 1 ? " wicket" : " wickets")}</p>
        <table>
          <thead><tr><th>Over</th><th>{teamName(match.innings[0].battingTeam)}</th>
            <th>{teamName(match.innings[1].battingTeam)}</th><th>Chase</th></tr></thead>
          <tbody>{comparison.map(row => <tr key={row.number}>
            <th scope="row">
              <button aria-label={"Review over " + row.number + " in innings " + current.number}
                onClick={() => reviewOver(row.number)}>{row.number}</button>
            </th>
            <td>{row.first.runs}/{row.first.wickets}</td>
            <td>{row.second.runs}/{row.second.wickets}</td>
            <td>{row.difference === 0 ? "Level" : (row.difference > 0 ? "+" : "") + row.difference}</td>
          </tr>)}</tbody>
        </table>
      </details>}
      {current && <nav className="score-jumps" aria-label="Scorecard sections">
        {!!current.partnerships?.length && <button onClick={() => document.getElementById("stands").focus()}>Partnerships</button>}
        {!!current.overScores?.length && <button onClick={() => {
          const chart = document.getElementById("over-chart");
          chart.open = true;
          chart.querySelector("summary").focus();
        }}>Overs</button>}
        <button onClick={() => document.getElementById("batting-card").focus()}>Batting</button>
        <button onClick={() => document.getElementById("bowling-card").focus()}>Bowling</button>
        {!!current.fallOfWickets?.length && <button onClick={() => document.getElementById("dismissals").focus()}>Fall of wickets</button>}
        <button onClick={() => document.getElementById("delivery-feed").focus()}>Commentary</button>
      </nav>}
      {current && <Link className="text-link" to={"/stats?team=" + current.battingTeam.id
        + "&opponent=" + current.bowlingTeam.id + "&innings=" + current.number}>
        Compare batting performances against {teamName(current.bowlingTeam)}
      </Link>}
      {current && <Link className="text-link" to={"/stats?metric=wickets&team=" + current.bowlingTeam.id
        + "&opponent=" + current.battingTeam.id + "&innings=" + current.number}>
        Compare bowling performances against {teamName(current.battingTeam)}
      </Link>}
      {current && <RunBreakdown innings={current} />}
      {current && <Partnerships innings={current} onDismissal={reviewWicket} />}
      {!!current?.overScores?.length && <details id="over-chart" className="over-chart">
        <summary>Runs per over · Innings {current.number}</summary>
        {current.overScores.length > 1 && <label>Recent form{" "}
          <select className="button button-soft" value={span} onChange={event => setSpan(Number(event.target.value))}>
            {[1, 2, 3, 5, 10].map(n => <option key={n} value={n}>Last {n} {n === 1 ? "over" : "overs"}</option>)}
          </select>
        </label>}
        {recent.count > 0 && <p>Last {recent.count} {recent.count === 1 ? "over" : "overs"}{current.overScores.at(-1).legalBalls < 6 && " including the partial over"} · {recent.runs}/{recent.wickets} off {recent.balls} balls</p>}
        {recent.balls > 0 && <p>Scoring rate over the last {recent.balls} legal balls · {formatRate(6 * recent.runs / recent.balls)} per over</p>}
        {recent.count > 0 && current.overScores.slice(-span).every(row => row.dots != null && row.boundaries != null) && (
          <p>Dots {current.overScores.slice(-span).reduce((sum, row) => sum + row.dots, 0)}
            {" · Boundaries "}{current.overScores.slice(-span).reduce((sum, row) => sum + row.boundaries, 0)}
            {" · Extras "}{current.overScores.slice(-span).reduce((sum, row) => sum + row.extras, 0)}</p>
        )}
        <p>Most runs in an over · {bestOver} (including extras)</p>
        {overMilestones(current.overScores).map(({ mark, number }) => (
          <button className="chart-mode" key={mark} onClick={() => reviewOver(number)}>
            {mark} up in over {number}
          </button>
        ))}
        {overFilters.map(([label]) => (
          <button key={label} className="chart-mode" aria-pressed={activeFilter === label}
            onClick={() => setOverFilter(activeFilter === label ? "" : label)}>{label}</button>
        ))}
        <button className="chart-mode" aria-pressed={cumulative} onClick={() => setCumulative(!cumulative)}>
          Cumulative score
        </button>
        <ol tabIndex={0} aria-label="Over scores">{chart.filter((_, index) => !keepOver || keepOver(current.overScores[index])).map(over => <li key={over.number}>
          <button aria-pressed={String(over.number) === String(reviewed?.number)} aria-label={"Review over " + over.number} onClick={() => reviewOver(over.number)}>Over {over.number}</button>
          <span aria-hidden="true"><i style={{ width: 100 * over.runs / peak + "%" }} /></span>
          <b>{over.runs}/{over.wickets} · {cumulative ? formatOvers((over.number - 1) * 6 + over.legalBalls) + " overs" : over.legalBalls + " of 6 balls"}</b>
          {over.bowler && <small>{over.bowler}{over.legalBalls === 6 && over.conceded === 0 && " · Maiden"} · Dots {over.dots} · Boundaries {over.boundaries} · Extras {over.extras}</small>}
        </li>)}</ol>
      </details>}

      {current && <div className="match-data-grid">
        <section className="surface-panel">
          <div className="panel-heading"><div><span className="section-kicker">BATTING SCORECARD</span><h3>{teamName(current.battingTeam)}</h3></div><span className="panel-step">{current.overs} OVERS</span></div>
          <div className="table-scroll" id="batting-card" tabIndex={0} role="region" aria-label="Batting figures"><table className="scorecard-table"><thead><tr><th>Batter</th><th aria-label="Runs">R</th><th aria-label="Balls faced">B</th><th>4s</th><th>6s</th><th aria-label="Strike rate">SR</th></tr></thead><tbody>
            {(current.battingCard || []).map((batter) => <tr key={batter.playerId}><td><strong>{batter.player}{batter.onStrike && <><span aria-hidden="true"> *</span><span className="sr-only"> on strike</span></>}</strong><small>{batter.howOut}</small>
              {current.overScores?.length > 0 && <button className="review-player" onClick={() => reviewPlayer(batter, true)}
                aria-label={"Recent balls faced by " + batter.player + " #" + batter.playerId}>Balls faced</button>}
              {batter.singles != null && <small>1s {batter.singles} · 2s {batter.twos} · 3s {batter.threes}</small>}
              {batter.dotsFaced != null && <small>{batter.dotsFaced} {batter.dotsFaced === 1 ? "dot" : "dots"}</small>}</td><td>{batter.runs}</td><td>{batter.balls}</td><td>{batter.fours}</td><td>{batter.sixes}</td><td>{batter.balls ? formatRate(batter.strikeRate) : "—"}</td></tr>)}
            {!current.battingCard?.length && <tr><td colSpan="6">No batting figures yet.</td></tr>}
          </tbody></table></div>
          {current.battingTeam.players?.some(player => !current.battingCard.some(row => row.playerId === player.id)) && (
            <details className="unused-players">
              <summary>{current.completed ? "Did not bat" : "Yet to bat"}</summary>
              {current.battingTeam.players.filter(player => !current.battingCard.some(row => row.playerId === player.id))
                .map(player => player.name).join(", ")}
            </details>
          )}
          {current.extras > 0 && current.extrasByType && <p className="extras-detail">
            Wides {current.extrasByType.WIDE || 0} · No-balls {current.extrasByType.NO_BALL || 0} · Byes {current.extrasByType.BYE || 0} · Leg byes {current.extrasByType.LEG_BYE || 0}
          </p>}
          <div className="scorecard-foot"><span>Extras</span><strong>{current.extras}</strong><span>Total</span><strong>{current.runs}/{current.wickets}</strong></div>
        </section>

        <section className="surface-panel">
          <div className="panel-heading"><div><span className="section-kicker">BOWLING SCORECARD</span><h3>{teamName(current.bowlingTeam)}</h3></div><span className="panel-step">BOWLERS</span></div>
          {current.bowlingTeam.players?.some(player => !current.bowlingCard.some(row => row.playerId === player.id)) && (
            <details className="unused-players">
              <summary>{current.completed ? "Did not bowl" : "Yet to bowl"}</summary>
              {current.bowlingTeam.players.filter(player => !current.bowlingCard.some(row => row.playerId === player.id))
                .map(player => player.name).join(", ")}
            </details>
          )}
          <div className="table-scroll" id="bowling-card" tabIndex={0} role="region" aria-label="Bowling figures"><table className="scorecard-table bowling-table"><thead><tr><th>Bowler</th><th aria-label="Overs">O</th><th aria-label="Maidens">M</th><th aria-label="Runs">R</th><th aria-label="Wickets">W</th><th aria-label="Economy rate">ECO</th></tr></thead><tbody>
            {(current.bowlingCard || []).map((bowler) => <tr key={bowler.playerId}><td>
              <strong>{bowler.player}</strong>
              <button className="review-player" onClick={() => reviewPlayer(bowler, false)}
                aria-label={"Recent balls bowled by " + bowler.player + " #" + bowler.playerId}>Balls bowled</button>
              {bowler.dotBalls != null && <small className="bowling-detail">
                Dots {bowler.dotBalls} · Wides {bowler.wides} · No-balls {bowler.noBalls}
              {bowler.wideRuns != null && <> · Extras conceded {bowler.wideRuns + bowler.noBallExtras}</>}
                {bowler.boundaryRuns != null && <> · Boundary runs {bowler.boundaryRuns}</>}
              </small>}
            </td><td>{bowler.overs}</td><td>{bowler.maidens}</td><td>{bowler.runs}</td><td>{bowler.wickets}</td><td>{bowler.legalBalls === 0 ? "—" : formatRate(bowler.economy)}</td></tr>)}
            {!current.bowlingCard?.length && <tr><td colSpan="6">No bowling figures yet.</td></tr>}
          </tbody></table></div>
          {current.partnerships?.at(-1)?.broken ? (
            <div className="partnership-panel"><span>LAST PARTNERSHIP</span>
              <strong>{current.partnerships.at(-1).runs} off {current.partnerships.at(-1).balls}</strong>
            </div>
          ) : (
            <div className="partnership-panel"><span>{current.completed ? "PARTNERSHIP AT CLOSE" : "CURRENT PARTNERSHIP"}</span>
              <strong>{current.partnershipRuns} off {current.partnershipBalls}</strong>
            </div>
          )}
          <div className="last-balls-panel">
            <span>LAST 12 DELIVERIES</span><BallChips balls={current.lastBalls} />
            {!!current.overScores?.length && <button className="button button-soft"
              onClick={() => reviewOver(current.overScores.at(-1).number)}>Review latest over</button>}
          </div>
        </section>
      </div>}

      <div className="match-data-grid secondary">
        <section className="surface-panel">
          <div className="panel-heading"><div><span className="section-kicker">BALL-BY-BALL</span><h3>Commentary {current && "· Innings " + current.number}</h3></div><button className="button button-soft feed-order" aria-pressed={oldestFirst}
            onClick={() => setOldestFirst(value => !value)}>{oldestFirst ? "Oldest first ↑" : "Latest first ↓"}</button></div>
          {feedError && <p role="alert">Could not refresh commentary. <button className="button button-soft" onClick={() => setRetry(n => n + 1)}>Retry</button></p>}
          {(!!current?.overScores?.length || !!commentary.length) && <div className="highlight-filter" role="group" aria-label="Filter recent deliveries">
            <input type="search" className="directory-search" aria-label="Search recent commentary"
              placeholder="Player, note, 1.2 or #ID" value={query} onChange={event => setQuery(event.target.value)} />
            <select id="review-over" className="button button-soft" aria-label="Review deliveries by over" value={over}
              onChange={event => setOver(event.target.value)}>
              <option value="">All recent overs</option>
              {(current?.overScores?.map(item => item.number).reverse() ?? [...new Set(commentary.map(ball => ball.overNumber))]).map(number =>
                <option key={number} value={number}>Over {number}</option>)}
            </select>
            <select className="button button-soft" aria-label="Commentary by bowler" value={bowler}
              onChange={event => setBowler(event.target.value)}>
              <option value="">All bowlers</option>
              {current.bowlingCard.map(line => (
                <option key={line.playerId} value={line.playerId}>{line.player} · #{line.playerId}</option>
              ))}
            </select>
            <select className="button button-soft" aria-label="Commentary by striker" value={facing}
              onChange={event => setFacing(event.target.value)}>
              <option value="">All strikers</option>
              {current.battingCard.map(line => (
                <option disabled={String(line.playerId) === partner} key={line.playerId} value={line.playerId}>{line.player} · #{line.playerId}</option>
              ))}
            </select>
            {(showAllFilters || partner) && <select className="button button-soft" aria-label="Commentary by non-striker"
              value={partner} onChange={event => setPartner(event.target.value)}>
              <option value="">All non-strikers</option>
              {current.battingCard.map(line => (
                <option disabled={String(line.playerId) === facing} key={line.playerId} value={line.playerId}>{line.player} · #{line.playerId}</option>
              ))}
            </select>}
            {current.strikerId && current.bowlerId && !current.completed && (
              <button onClick={() => {
                setPartner("");
                setFacing(String(current.strikerId));
                setBowler(String(current.bowlerId));
                setFilter("All");
                setQuery("");
                setPages([]);
                setOver("");
              }}>Current matchup</button>
            )}
            {deliveryFilters.filter(label => showAllFilters || label === filter ||
              ["All", "Wickets", "Boundaries", "Extras", "Dot balls", "Sixes", "Wides", "No-balls", "Run-outs", "Fours", "Byes", "Leg byes"].includes(label)
            ).map(label =>
              <button key={label} aria-pressed={filter === label} onClick={() => setFilter(label)}>
                {label}
                <span aria-hidden="true"> · {deliveryCount(selection, label)}</span>
              </button>)}
            <button aria-expanded={showAllFilters} onClick={() => setShowAllFilters(value => !value)}>
              {showAllFilters ? "Fewer filters" : "More filters"}
            </button>
            {(query || partner || facing || bowler || filter !== "All") && highlights.length > 0 && (
              <button onClick={() => { setQuery(""); setPartner(""); setFacing(""); setBowler(""); setFilter("All"); }}>Clear filters</button>
            )}
            {over && <button onClick={() => setOver("")}>All recent overs</button>}
            {facing && partner && <button onClick={() => {
              setFacing(partner);
              setPartner(facing);
            }}>Swap batting ends</button>}
            {reviewed && <div className="over-review">
              <strong>Over {over} · {reviewed.runs}/{reviewed.wickets} · {reviewed.legalBalls} of 6 balls</strong>
              {reviewed.extras != null && <span>Off the bat {reviewed.runs - reviewed.extras} · Extras {reviewed.extras}</span>}
              {reviewed.conceded != null && <span>Bowler conceded {reviewed.conceded} · Byes and leg byes {reviewed.runs - reviewed.conceded}</span>}
              {current.target && atOver && atOver.runs < current.target && remainingAtReview > 0 &&
                (!current.completed || reviewed.number < current.overScores.length) && (
                <span>Needed {current.target - atOver.runs} off {remainingAtReview} {remainingAtReview === 1 ? "ball" : "balls"}
                  {" · Required rate "}{formatRate((current.target - atOver.runs) * 6 / remainingAtReview)}
                </span>
              )}
              {atOver && <strong>Score {reviewed.legalBalls === 6 ? "after" : "during"} this over · {atOver.runs}/{atOver.wickets}</strong>}
              <button disabled={reviewed.number === 1} onClick={() => setOver(reviewed.number - 1)}>Previous over</button>
              <button disabled={reviewed.number === current.overScores.length}
                onClick={() => setOver(reviewed.number + 1)}>Next over</button>
            </div>}
            {selection.length > 0 && facing && bowler && (
              <small className="matchup-summary">
                This selection · {matchupRuns} off the bat
                {" · "}{matchupBalls} legal {matchupBalls === 1 ? "ball" : "balls"}
                {matchupBalls > 0 && <> · Strike rate {formatRate(100 * matchupRuns / matchupBalls)}</>}
                {" · "}{selection.filter(ball => [4, 6].includes(ball.runsOffBat)).length} boundaries
                {" · "}{deliveryCount(selection, "Dot balls")} dots
                {" · "}{deliveryCount(selection, "Bowler wickets")} wickets credited to the bowler
              </small>
            )}
            {highlights.length > 0 && (query || partner || facing || bowler || filter !== "All") && (
              <small className="filtered-total">
                Selected deliveries · {highlights.reduce((sum, ball) => sum + (ball.runsOffBat || 0) + (ball.extraRuns || 0), 0)}/{highlights.filter(ball => ball.wicket).length}
                {" off "}{selectedBalls} legal {selectedBalls === 1 ? "ball" : "balls"}
                {" · Extras "}{highlights.reduce((sum, ball) => sum + (ball.extraRuns || 0), 0)}
                {" · Off the bat "}{highlights.reduce((sum, ball) => sum + (ball.runsOffBat || 0), 0)}
                {" · Wides and no-balls "}{deliveryCount(highlights, "Wides and no-balls")}
              </small>
            )}
            {!over && (hasMore || pages.length > 0) && <div className="over-review">
              <strong>Delivery history · Page {pages.length + 1}</strong>
              <button disabled={feedLoading || !hasMore} onClick={() => setPages([...pages, commentary.at(-1).sequence])}>
                Earlier deliveries
              </button>
              <button disabled={feedLoading || !pages.length} onClick={() => setPages(pages.slice(0, -1))}>
                Newer deliveries
              </button>
              {pages.length > 1 && <button onClick={() => setPages([])}>Latest deliveries</button>}
            </div>}
            {over && commentary.length > 0 && <small>
              Bowled by {[...new Set(commentary.map(ball => ball.bowler))].join(", ")}
              {" · "}{commentary.length} {commentary.length === 1 ? "delivery" : "deliveries"}
              {" · "}{deliveryCount(commentary, "Dot balls")} dots
            </small>}
            <small role="status">Showing {highlights.length} of {!over && !pages.length && "the last "}{commentary.length} {commentary.length === 1 ? "delivery" : "deliveries"}</small>
          </div>}
          <div id="delivery-feed" className="commentary-feed" tabIndex={0} role="region" aria-label="Delivery commentary">
            {highlights.map((event, index) => <article key={event.sequence} className={"commentary-row " + (!oldestFirst && index === 0 ? "commentary-new" : "")}>
              <span className={"commentary-chip " + ballTone(event.label)}>{event.label}</span>
              <div>
                {scores.has(event.sequence) && <small className="delivery-score">
                  Score {scores.get(event.sequence).runs}/{scores.get(event.sequence).wickets}
                </small>}
                {over && event.sequence === dismissalBall && <strong className="selected-wicket">Selected wicket</strong>}
                <strong>{event.overNumber - 1}.{event.ballInOver} · {describeBall(event)}</strong><small>#{event.sequence} · {event.striker} facing {event.bowler}{event.nonStriker && " · Non-striker " + event.nonStriker}</small></div>
            </article>)}
            {feedLoading && !commentary.length && <p role="status">Loading deliveries…</p>}
            {!!commentary.length && !highlights.length && <button className="button button-soft" onClick={() => { setQuery(""); setPartner(""); setFacing(""); setBowler(""); setFilter("All"); }}>
              No matching deliveries. Clear filters
            </button>}
            {!feedLoading && !feedError && !commentary.length && <div className="empty-inline">Commentary will appear as the scorer enters deliveries.</div>}
          </div>
        </section>
        <section className="surface-panel">
          <div className="panel-heading"><div><span className="section-kicker">WICKETS</span><h3 id="dismissals" tabIndex={-1}>Fall of wickets</h3></div><span className="panel-step">{current?.fallOfWickets?.length || 0} WICKETS</span></div>
          {current?.fallOfWickets?.length ? <div className="fall-list">{current.fallOfWickets.map((wicket) => <div key={wicket.wicket}><span>{wicket.wicket} WKT</span><strong>{wicket.score}/{wicket.wicket}</strong><small>{wicket.batter} · {wicket.overs} ov</small>
            {wicket.overNumber && current.overScores?.length > 0 && (
              <button className="button button-soft" onClick={() => reviewWicket(wicket)}>Review wicket {wicket.wicket}</button>
            )}
          </div>)}</div> : <div className="empty-inline">No wickets have fallen in this innings.</div>}
        </section>
      </div>
    </div>
  );
}
