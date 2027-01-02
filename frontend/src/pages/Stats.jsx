import React, { useEffect, useRef, useState } from "react";
import { animate } from "motion/mini";
import { ChevronDown, Trophy } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import useTournament from "../matchday/useTournament";
import { formatOvers } from "../lib/scoreFormat";
import { rankings, isBowlingMetric } from "../matchday/rankings";
import { fixtureDay, teamName } from "../matchday/fixtures";
import "./stats.css";

const feeds = ["matches"];
const measures = {
  strikeRate: ["Strike rate", "run", "runs"],
  economy: ["Economy", "run", "runs"],
  runs: ["Runs", "run", "runs"],
  highest: ["Highest score", "run", "runs"],
  milestones: ["Scores of 50 or more", "score of 50 or more", "scores of 50 or more"],
  boundaries: ["Boundaries", "boundary", "boundaries"],
  sixes: ["Sixes", "six", "sixes"],
  fours: ["Fours", "four", "fours"],
  nonBoundaryRuns: ["Non-boundary runs", "run", "runs"],
  boundaryRuns: ["Boundary runs", "run", "runs"],
  wickets: ["Wickets", "wicket", "wickets"],
  hauls: ["Three or more wickets", "three-wicket haul", "three-wicket hauls"],
  dotBalls: ["Dot balls", "dot ball", "dot balls"],
  maidens: ["Maidens", "maiden", "maidens"],
  bestWickets: ["Wickets in an innings", "wicket", "wickets"],
};
const metrics = Object.keys(measures);
const groups = [
  ["Batting", metrics.filter(key => !isBowlingMetric(key))],
  ["Bowling", metrics.filter(isBowlingMetric)],
];

export default function Stats() {
  const { matches, failed, refresh, refreshing } = useTournament(feeds);
  const [params, setParams] = useSearchParams();
  const initialMetric = params.get("metric");
  const [metric, setMetric] = useState(metrics.includes(initialMetric) ? initialMetric : "runs");
  const [team, setTeam] = useState(params.get("team") || "");
  const list = useRef(null);
  const playerSearch = useRef(null);
  const [finalOnly, setFinalOnly] = useState(params.get("completed") === "1");
  const [competition, setCompetition] = useState(params.get("competition") || "");
  const cups = [...new Set(matches?.map((match) => match.cupName).filter(Boolean))];
  const games = React.useMemo(() => (matches || []).filter(match => !finalOnly || match.status === "COMPLETED").filter(
    (match) =>
      !competition ||
      (competition === "league" ? !match.cupName : match.cupName === competition.slice(4)),
  ), [matches, finalOnly, competition]);
  const teams = new Map();
  for (const match of matches || []) {
    for (const side of [match.team1, match.team2]) if (side) teams.set(side.id, side);
  }
  const [overs, setOvers] = useState(params.get("overs") || "");
  const formats = [...new Set((matches || []).map(game => game.oversPerInnings))].sort((a, b) => a - b);
  const [appearances, setAppearances] = useState(["2", "3", "5", "10"].includes(params.get("played")) ? params.get("played") : "");
  const [result, setResult] = useState(["Won", "Lost", "Tied"].includes(params.get("result")) ? params.get("result") : "");
  const [podium, setPodium] = useState(params.get("podium") === "1");
  const [minimum, setMinimum] = useState(["6", "12", "30", "60"].includes(params.get("min")) ? params.get("min") : "");
  const [innings, setInnings] = useState(["1", "2"].includes(params.get("innings")) ? params.get("innings") : "");
  const [day, setDay] = useState(params.get("date") || "");
  const [venue, setVenue] = useState(params.get("venue") || "");
  const venues = [...new Set((matches || []).map(match => match.venue?.trim()).filter(Boolean))].sort();
  const [opponent, setOpponent] = useState(params.get("opponent") || "");
  const [query, setQuery] = useState(params.get("q") || "");
  useEffect(() => {
    const next = new URLSearchParams();
    if (metric !== "runs") next.set("metric", metric);
    if (overs) next.set("overs", overs);
    if (appearances) next.set("played", appearances);
    if (result) next.set("result", result);
    if (podium) next.set("podium", "1");
    if (minimum) next.set("min", minimum);
    if (innings) next.set("innings", innings);
    if (day) next.set("date", day);
    if (venue) next.set("venue", venue);
    if (team) next.set("team", team);
    if (opponent) next.set("opponent", opponent);
    if (competition) next.set("competition", competition);
    if (finalOnly) next.set("completed", "1");
    if (query) next.set("q", query);
    if (params.toString() !== next.toString()) setParams(next, { replace: true });
  }, [metric, result, podium, team, opponent, day, venue, innings, appearances, minimum, overs, competition, finalOnly, query, params, setParams]);
  const leaders = React.useMemo(() => {
    const fixtures = games.filter(game =>
      (!day || fixtureDay(game) === day) && (!venue || game.venue?.trim() === venue) && (!overs || String(game.oversPerInnings) === overs));
    return rankings(fixtures, metric, team, opponent, innings, Number(minimum), Number(appearances), result);
  }, [games, metric, team, opponent, day, venue, innings, appearances, minimum, overs, result]);
  const ranked = podium ? leaders.filter(row => row.rank <= 3) : leaders;
  const rows = ranked.filter(row => query.trim().startsWith("#")
    ? "#" + row.playerId === query.trim()
    : row.name.toLowerCase().includes(query.trim().toLowerCase()));
  const titles = {
    economy: "Lowest economy",
    strikeRate: "Highest strike rate",
    hauls: "Innings with three or more wickets",
    bestWickets: "Most wickets in one innings",
    highest: "Highest individual score",
  };
  const byRate = metric === "economy" || metric === "strikeRate";
  const scale = byRate ? Math.max(1, ...leaders.map(row => row.balls)) : leaders[0]?.value;
  const ready = rows.length > 0;
  useEffect(() => {
    if (!ready || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = animate(
      list.current,
      { opacity: [0.45, 1], transform: ["translateY(8px)", "translateY(0)"] },
      { duration: 0.24 },
    );
    return () => animation.cancel();
  }, [metric, team, competition, finalOnly, ready]);
  return (
    <section className="player-stats">
      <header>
        <Trophy size={34} aria-hidden="true" />
        <div>
          <h1>Player rankings</h1>
          <p>{finalOnly ? "Completed matches only." : "Includes live and completed innings."} Select a player to see the scorecards.</p>
        </div>
      </header>
      <div className="rank-controls">
        {groups.map(([name, keys]) => (
          <div key={name} role="group" aria-label={name}>
            <strong>{name}</strong>
            {keys.map(key => (
              <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>
                {measures[key][0]}
              </button>
            ))}
          </div>
        ))}
        <button aria-pressed={podium} onClick={() => setPodium(value => !value)}>
          Top three ranks
        </button>
        <button aria-pressed={finalOnly} onClick={() => setFinalOnly(value => !value)}>
          Completed matches only
        </button>
        {cups.length > 0 && (
          <select
            aria-label="Competition"
            value={competition}
            onChange={event => setCompetition(event.target.value)}
          >
            <option value="">All competitions</option>
            <option value="league">League only</option>
            {cups.map((name) => (
              <option key={name} value={"cup:" + name}>
                {name}
              </option>
            ))}
          </select>
        )}
        <select aria-label="Result for the player’s team" value={result} onChange={event => setResult(event.target.value)}>
          <option value="">{finalOnly ? "All results" : "All results and live games"}</option>
          <option value="Won">Wins</option>
          <option value="Lost">Losses</option>
          <option value="Tied">Ties</option>
        </select>
        {result && <button onClick={() => setResult("")}>Remove result filter</button>}
        {(formats.length > 1 || overs) && (
          <select value={overs} aria-label="Overs per innings" onChange={event => setOvers(event.target.value)}>
            <option value="">All formats</option>
            {formats.map(n => <option key={n} value={n}>{n} {n === 1 ? "over" : "overs"} per innings</option>)}
          </select>
        )}
        <select value={appearances} aria-label="Minimum innings" onChange={event => setAppearances(event.target.value)}>
          <option value="">Any number of innings</option>
          {[2, 3, 5, 10].map(n => <option key={n} value={n}>At least {n} innings</option>)}
        </select>
        <select value={minimum} aria-label="Minimum balls" onChange={event => setMinimum(event.target.value)}>
          <option value="">Any number of balls</option>
          {[6, 12, 30, 60].map(n => <option key={n} value={n}>
            At least {n} balls {isBowlingMetric(metric) ? "bowled" : "faced"}
          </option>)}
        </select>
        <select value={innings} aria-label="Innings in the match" onChange={event => setInnings(event.target.value)}>
          <option value="">Both innings</option>
          <option value="1">First innings</option>
          <option value="2">Second innings</option>
        </select>
        <input type="date" aria-label="Rankings by match date" value={day}
          onChange={event => setDay(event.target.value)} />
        {(venues.length > 0 || venue) && (
          <select aria-label="Rankings by ground" value={venue} onChange={event => setVenue(event.target.value)}>
            <option value="">All grounds</option>
            {venue && !venues.includes(venue) && <option value={venue}>{venue}</option>}
            {venues.map(name => <option key={name}>{name}</option>)}
          </select>
        )}
        <select aria-label="Filter by team" value={team} onChange={event => {
          setTeam(event.target.value);
          if (opponent === event.target.value) setOpponent("");
        }}>
          <option value="">All teams</option>
          {[...teams.values()].map((side) => (
            <option key={side.id} value={side.id}>
              {teamName(side)}
            </option>
          ))}
        </select>
        <select aria-label="Filter by opponent" value={opponent} onChange={event => setOpponent(event.target.value)}>
          <option value="">All opponents</option>
          {[...teams.values()].filter(side => String(side.id) !== team).map(side => <option key={side.id} value={side.id}>{teamName(side)}</option>)}
        </select>
        {team && opponent && <button onClick={() => {
          setTeam(opponent);
          setOpponent(team);
        }}>Reverse pairing</button>}
        <input ref={playerSearch} className="directory-search" type="search" aria-label="Search players"
          placeholder="Player name or #ID" value={query} onChange={e => setQuery(e.target.value)} />
        {query && <button onClick={() => {
          setQuery("");
          playerSearch.current?.focus();
        }}>Clear player search</button>}
        {(query || result || podium || day || overs || appearances || minimum || innings || venue || competition || finalOnly || team || opponent) && (
          <button onClick={() => {
            setResult("");
            setPodium(false);
            setTeam("");
            setOpponent("");
            setCompetition("");
            setFinalOnly(false);
            setOvers("");
            setAppearances("");
            setMinimum("");
            setInnings("");
            setVenue("");
            setDay("");
            setQuery("");
          }}>Clear filters</button>
        )}
      </div>
      {failed.length > 0 && (
        <div role="alert" className="board-warning">
          Could not refresh the rankings.{" "}
          <button onClick={refresh} disabled={refreshing}>
            Retry
          </button>
        </div>
      )}
      <p role="status">
        {matches
          ? ready
            ? (titles[metric] ?? "Most " + measures[metric][0].toLowerCase()) + " · " + rows.length + (rows.length === 1 ? " player" : " players")
            : leaders.length ? podium ? "No player in the top three matches your search." : "No player matches your search."
            : appearances ? "No players qualify. Try fewer innings or balls."
            : minimum ? "No players qualify. Try fewer balls."
            : result ? "No qualifying scores for this result. Try another result."
            : byRate ? "No legal deliveries recorded yet."
            : metric === "highest" ? "No runs recorded yet." : "No " + measures[metric][0].toLowerCase() + " recorded yet."
          : refreshing
            ? "Loading scorecards…"
            : ""}
      </p>
      {byRate && ready && <p>Bars show legal balls. Use Minimum balls to compare longer spells or innings.</p>}
      <div ref={list} key={metric + team + competition + finalOnly}>
        {rows.map((row) => (
          <details key={row.id}>
            <summary>
              <b className="place" data-leader={row.rank === 1}>{row.rank}</b>
              <span>
                <strong>{row.name}</strong>
                <small>{teamName(row.team)} · #{row.playerId}</small>
                <span className="rank-track">
                  <span style={{ width: (100 * (byRate ? row.balls : row.value)) / scale + "%" }} />
                </span>
              </span>
              <span className="rank-figures">
                <strong>{byRate ? row.rate : row.value}</strong>
                <small>
                  {byRate ? row.balls + (row.balls === 1 ? " ball" : " balls")
                    : (isBowlingMetric(metric) ? "Econ" : metric === "highest" ? "Overall SR" : "SR") + " " + row.rate}
                </small>
              </span>
              <ChevronDown size={18} aria-hidden="true" />
            </summary>
            <p className="player-totals">
              {row.appearances.length} innings · {row.runs} {row.runs === 1 ? "run" : "runs"}
              {isBowlingMetric(metric) ? " conceded in " + formatOvers(row.balls) + " overs"
                : " off " + row.balls + (row.balls === 1 ? " ball" : " balls")}
              {row.wickets != null && <> · {row.wickets} {row.wickets === 1 ? "wicket" : "wickets"}
                {" · Average "}{row.average} · Balls per wicket {row.bowlingStrikeRate}</>}
              {row.outs != null && <> · {row.outs} {row.outs === 1 ? "dismissal" : "dismissals"} · Average {row.average}</>}
            </p>
            {row.appearances.map((a) => (
              <Link key={a.matchId} to={"/matches/" + a.matchId + "?innings=" + a.innings}>
                <span>#{a.matchId} vs {teamName(a.opponent)}{a.result && " · " + a.result}
                  <small>{a.wickets != null
                    ? a.wickets + "/" + a.runs + " in " + formatOvers(a.balls) + " overs"
                    : a.runs + " off " + a.balls + (a.howOut ? " · " + a.howOut : "")}</small>
                </span>
                <b>
                  {byRate
                    ? a.balls ? (a.runs * (metric === "economy" ? 6 : 100) / a.balls).toFixed(2) : "—"
                    : a.value + " " + measures[metric][a.value === 1 ? 1 : 2]}
                </b>
              </Link>
            ))}
          </details>
        ))}
      </div>
    </section>
  );
}
