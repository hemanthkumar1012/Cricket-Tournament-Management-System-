import { formatOvers } from "../lib/scoreFormat";
import { Link, useSearchParams } from "react-router-dom";
import { source } from "../lib/source";
import React, { useEffect, useState } from "react";
import "./league.css";
import { api } from "../lib/api";

const outcomes = { W: "Won", L: "Lost", T: "Tied", NR: "No result" };

function RecentForm({ team, form }) {
  if (!form?.length) return null;
  return (
    <nav aria-label={team + " recent results"} className="league-form">
      <span>Latest first · {form.reduce((total, game) => total + (game.outcome === "W" ? 2 : game.outcome === "L" ? 0 : 1), 0)} of {form.length * 2} points</span>
      {form.map(({ matchId, outcome, opponent, result }) => (
        <Link key={matchId} to={"/matches/" + matchId} data-result={outcome}
          aria-label={outcomes[outcome] + (opponent ? " against " + opponent : "") + ", match " + matchId}>
          <b>{outcome}</b>
          <span>{opponent || "Match #" + matchId}{result && <small>{result}</small>}</span>
        </Link>
      ))}
    </nav>
  );
}

export default function PointsTable() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") || "";
  const playedOnly = params.get("played") === "1";
  const unbeaten = params.get("unbeaten") === "1";
  const last = params.get("last") || "";
  const inspect = params.get("side") || "";
  function filter(key, value) {
    const next = new URLSearchParams(params);
    if (key === "side") next.delete("against");
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }
  const [rows, setRows] = useState([]);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [connection, setConnection] = useState("Connecting");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let revision = 0;
    let timer;
    let busy = false;
    const load = async () => {
      if (busy || (timer && document.hidden)) return;
      busy = true;
      const request = ++revision;
      try {
        const data = await api.standings();
        if (active && request === revision) {
          if (!Array.isArray(data)) throw new Error("Could not read the points table.");
          setLoaded(true);
          setRows(data);
          setError("");
        }
      } catch (err) {
        if (active && request === revision) setError(err.message || "Unable to load standings");
      } finally {
        busy = false;
      }
    };
    load();
    if (source.practice) {
      setConnection("Local scores");
      const key = source.personal ? "cricpulse.personal.v1" : "cricpulse.practice.v1";
      const onStorage = event => {
        if (event.key === key || event.key === null) load();
      };
      window.addEventListener("storage", onStorage);
      return () => {
        active = false;
        window.removeEventListener("storage", onStorage);
      };
    }
    const poll = () => {
      if (!active || timer) return;
      setConnection("Checking every 15 seconds");
      timer = window.setInterval(load, 15000);
      document.addEventListener("visibilitychange", load);
    };
    if (!window.EventSource) {
      poll();
      return () => {
        active = false;
        clearInterval(timer);
        document.removeEventListener("visibilitychange", load);
      };
    }
    const stream = new EventSource(api.standingsStreamUrl());
    stream.onopen = () => {
      if (!active) return;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
      timer = null;
      setConnection("Live");
    };
    stream.addEventListener("standings", (event) => {
      try {
        if (active) {
          const latest = JSON.parse(event.data);
          if (!Array.isArray(latest)) throw new Error();
          setLoaded(true);
          setRows(latest);
          revision++;
          clearInterval(timer);
          timer = null;
          document.removeEventListener("visibilitychange", load);
          setConnection("Live");
          setError("");
        }
      } catch {
        if (active) {
          setError("Could not read the live table. Checking the latest scores.");
          poll();
          load();
        }
      }
    });
    stream.onerror = poll;
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
      stream.close();
    };
  }, [attempt]);

  function inspectTeam(id) {
    filter("side", String(id));
    document.getElementById("team-form")?.focus();
  }
  const ranked = rows.map((row, index) => ({ ...row, position: index + 1 }));
  const selected = ranked.find(row => String(row.teamId) === inspect);
  const rival = ranked.find(row => String(row.teamId) === params.get("against") && row !== selected);
  const nextSide = selected && ranked[selected.position - 2];
  const visible = ranked
    .filter(row => !last || row.form?.[0]?.outcome === last)
    .filter(row => !unbeaten || (row.played > row.noResult && row.lost === 0))
    .filter(row => !playedOnly || row.played > 0)
    .filter(row => [row.team, row.shortName].some(name => name?.toLowerCase().includes(query.trim().toLowerCase())));
  return (
    <div className="page-stack league-points">
      <div className="page-intro">
        <div>
          <span className="section-kicker">LEAGUE RANKINGS</span>
          <h2>Points table</h2>
          <p>
            Only league matches count towards points. Cup results appear in the draw. Teams level on
            points are sorted by net run rate, then wins. Select a team for its fixtures.
          </p>
        </div>
        <span className="connection-pill">
          <i /> {connection}
        </span>
      </div>
      {error && <div className="notice notice-error" role="alert">{error}
        <button className="button button-soft" onClick={() => { setError(""); setAttempt(n => n + 1); }}>Retry</button>
      </div>}
      <section className="surface-panel standings-panel">
        <div className="panel-heading">
          <div>
            <span className="section-kicker">CURRENT STANDINGS</span>
            <h3>League table</h3>
          </div>
          <span className="panel-step">{visible.length} of {rows.length} {rows.length === 1 ? "side" : "sides"}</span>
        </div>
        <input type="search" className="directory-search" aria-label="Find a team in the table"
          placeholder="Team name or abbreviation" value={query} onChange={e => filter("q", e.target.value)} />
        <label className="played-filter">
          <input type="checkbox" checked={playedOnly} onChange={event => filter("played", event.target.checked ? "1" : "")} />
          Only teams with a result
        </label>
        <label className="played-filter">
          <input type="checkbox" checked={unbeaten} onChange={event => filter("unbeaten", event.target.checked ? "1" : "")} />
          Unbeaten in completed games
        </label>
        <label className="form-filter">Latest result
          <select value={last} onChange={event => filter("last", event.target.value)}>
            <option value="">All teams</option>
            {Object.entries(outcomes).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
        </label>
        {(query || unbeaten || playedOnly || last) && (
          <button className="button button-soft" onClick={() => {
            const next = new URLSearchParams(params);
            next.delete("last");
            next.delete("unbeaten");
            next.delete("played");
            next.delete("q");
            setParams(next, { replace: true });
          }}>Clear table filters</button>
        )}
        {!!rows.length && !visible.length && <p role="status">No teams match these filters.</p>}
        <ol className="mobile-points">
          {visible.map(row => (
            <li key={row.teamId}>
              <strong>
                {row.position}. <Link to={"/fixtures?competition=league&team=" + row.teamId}>{row.team}</Link>
              </strong>
              <b>{row.points} {row.points === 1 ? "pt" : "pts"}</b>
              <span>
                P {row.played} · W {row.won} · L {row.lost} · T/NR {row.tiedNoResult}
              </span>
              <span>NRR {Number(row.netRunRate).toFixed(3)}</span>
              <button className="inspect-team" onClick={() => inspectTeam(row.teamId)}
                aria-label={"View form for " + row.team}>View form</button>
            </li>
          ))}
        </ol>
        {visible.length ? (
          <div className="table-scroll" role="region" aria-label="League points" tabIndex={0}>
            <table className="standings-table">
              <thead>
                <tr>
                  <th>Pos</th>
                  <th>Team</th>
                  <th aria-label="Played">P</th>
                  <th aria-label="Won">W</th>
                  <th aria-label="Lost">L</th>
                  <th aria-label="Tied or no result">T/NR</th>
                  <th>NRR</th>
                  <th>Pts</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(row => (
                  <tr key={row.teamId}>
                    <td>
                      <span className={"position-number " + (row.position === 1 ? "top" : "")}>
                        {row.position}
                      </span>
                    </td>
                    <td>
                      <Link to={"/fixtures?competition=league&team=" + row.teamId}>{row.team}</Link>
                    </td>
                    <td>{row.played}</td>
                    <td>{row.won}</td>
                    <td>{row.lost}</td>
                    <td>{row.tiedNoResult}</td>
                    <td>{Number(row.netRunRate).toFixed(3)}</td>
                    <td>
                      <button className="inspect-team" onClick={() => inspectTeam(row.teamId)}
                        aria-label={"View form for " + row.team}>{row.points}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !rows.length && (
          <div className="empty-panel">
            {loaded ? "Register teams to see the league table." : error ? "Standings unavailable." : "Loading standings…"}
          </div>
        )}
      </section>
      {rows.some(row => row.faced != null) && <section className="rate-check">
        <label>Check a team’s form and net run rate
          <select id="team-form" value={inspect} onChange={event => filter("side", event.target.value)}>
            <option value="">Select a team</option>
            {rows.map(row => <option key={row.teamId} value={row.teamId}>{row.team}</option>)}
          </select>
        </label>
        {selected && <div role="status">
          <h3>{selected.team} · Rank {selected.position}</h3>
          <p>{selected.points} points · {selected.position === 1 ? "First in the table" : selected.points === rows[0].points ? "Level on points at the top"
            : (rows[0].points - selected.points) + " behind the leaders"}</p>
          <label>Compare with
            <select value={rival?.teamId ?? ""} onChange={event => filter("against", event.target.value)}>
              <option value="">Choose another team</option>
              {ranked.filter(row => row !== selected).map(row =>
                <option key={row.teamId} value={row.teamId}>{row.team}</option>)}
            </select>
          </label>
          {nextSide && <p>
            {nextSide.team} are one place above · {nextSide.points === selected.points
              ? "Level on points" : "Points gap " + (nextSide.points - selected.points)}
            {" "}<button className="button button-soft" onClick={() => filter("against", String(nextSide.teamId))}>
              Compare with rank {nextSide.position}
            </button>
          </p>}
          {rival && <div className="form-comparison">
            <p>{rival.team} · Rank {rival.position} · {rival.points} points · NRR {Number(rival.netRunRate).toFixed(3)}</p>
            <p>{selected.team} · {selected.points === rival.points ? "Level on points" :
              Math.abs(selected.points - rival.points) + (Math.abs(selected.points - rival.points) === 1 ? " point" : " points")
              + (selected.points > rival.points ? " ahead" : " behind")}</p>
            <button className="button button-soft" onClick={() => {
              const next = new URLSearchParams(params);
              next.set("side", String(rival.teamId));
              next.set("against", String(selected.teamId));
              setParams(next, { replace: true });
            }}>Reverse comparison</button>
            <table className="league-duel">
              <caption>Completed league matches</caption>
              <thead><tr><th scope="col">Record</th>{[selected, rival].map(row =>
                <th scope="col" key={row.teamId}>{row.shortName || row.team}</th>)}</tr></thead>
              <tbody>{[
                ["Won", row => row.won],
                ["Lost", row => row.lost],
                ["Tied", row => row.tied],
                ["Wickets taken", row => row.wicketsTaken],
                ["Extras given", row => row.extrasGiven],
                ["Run rate", row => row.faced ? (6 * row.scored / row.faced).toFixed(2) : null],
              ].map(([label, read]) => <tr key={label}>
                <th scope="row">{label}</th>
                <td>{read(selected) ?? "—"}</td><td>{read(rival) ?? "—"}</td>
              </tr>)}</tbody>
            </table>
            <Link className="button button-soft" to={"/fixtures?competition=league&team=" + selected.teamId + "&opponent=" + rival.teamId}>
              Head-to-head fixtures
            </Link>
          </div>}
          {rival && <Link className="button button-soft" to={"/stats?" + new URLSearchParams({
            team: selected.teamId, opponent: rival.teamId, competition: "league", completed: "1",
          })}>Players in completed head-to-head matches</Link>}
          <RecentForm {...selected} />
          {selected.battedFirst > 0 && <p>Batting first · Won {selected.defended} of {selected.battedFirst}</p>}
          {selected.tossWins > 0 && <p>After winning the toss · Won {selected.winsAfterToss} of {selected.tossWins}</p>}
          {selected.chased > 0 && <p>Chasing · Won {selected.chaseWins} of {selected.chased}</p>}
          {selected.noResult != null && <p>Tied {selected.tied} · No result {selected.noResult}</p>}
          {selected.played > selected.noResult && <p>
            Win percentage · {(selected.won * 100 / (selected.played - selected.noResult)).toFixed(1)}% excluding washouts
          </p>}
          {selected.extrasGiven != null && selected.played > selected.noResult && <>
            <p>Wickets taken {selected.wicketsTaken} · Lost {selected.wicketsLost}</p>
            <p>Extras received {selected.extrasReceived} · Conceded {selected.extrasGiven}</p>
          </>}
          {selected.wicketsLost != null && selected.played > selected.noResult && <p>
            Runs per wicket lost · {selected.wicketsLost ? (selected.scored / selected.wicketsLost).toFixed(2) : "No wickets lost"}
            {" · Runs per wicket taken · "}{selected.wicketsTaken ? (selected.conceded / selected.wicketsTaken).toFixed(2) : "No wickets taken"}
          </p>}
          <p>Scored {selected.scored} in {formatOvers(selected.faced)} overs
            {selected.faced > 0 && <b> · {(selected.scored * 6 / selected.faced).toFixed(3)} per over</b>}
          </p>
          <p>Conceded {selected.conceded} in {formatOvers(selected.bowled)} overs
            {selected.bowled > 0 && <b> · {(selected.conceded * 6 / selected.bowled).toFixed(3)} per over</b>}
          </p>
          {selected.unusedBowlingBalls > 0 && <p>Actual overs bowled · {formatOvers(selected.bowled - selected.unusedBowlingBalls)}.
            The full quota includes {selected.unusedBowlingBalls} unused {selected.unusedBowlingBalls === 1 ? "ball" : "balls"} after bowling out the opposition.</p>}
          <strong>Net run rate {Number(selected.netRunRate).toFixed(3)}</strong>
          {selected.unusedBalls > 0 && <p>Actual overs faced · {formatOvers(selected.faced - selected.unusedBalls)}.
            The full quota adds {selected.unusedBalls} unused {selected.unusedBalls === 1 ? "ball" : "balls"} for all-out innings.</p>}
          <p>Overs include the full quota for all-out innings.</p>
          <Link className="button button-soft" to={"/stats?competition=league&team=" + selected.teamId}>
            View league players
          </Link>
        </div>}
      </section>}
      <details className="league-guide">
        <summary>How is net run rate calculated?</summary>
        <p>Subtract the runs conceded per over from the runs scored per over across all qualifying innings.
          An all-out side uses its full quota. A washout contributes no runs or balls.</p>
        <p>For example, 90 in 10 overs against 76 in 9.3 overs gives 9.000 − 8.000 = +1.000.
          Here 9.3 overs means 57 balls.</p>
      </details>
      <p className="table-note">
        P = played · W = won · L = lost · T/NR = tied or no result. A win earns two points and a tie
        or no result earns one. Net run rate uses the full over quota for an all-out innings.
      </p>
    </div>
  );
}
