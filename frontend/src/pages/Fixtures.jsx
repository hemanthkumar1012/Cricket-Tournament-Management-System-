import useSavedMatches from "../matchday/useSavedMatches";
import Reschedule from "./Reschedule";
import { chaseSummary } from "../matchday/chase";
import { roundName } from "../cup/draw";
import { winMethod, headToHead, simultaneousFixture, fixtureDay, matchGroups, scoreFor, matchesSearch, startTime } from "../matchday/fixtures";
import useTournament from "../matchday/useTournament";
import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";

const label = (status) => status === "INNINGS_BREAK" ? "Innings break" : status?.replaceAll("_", " ") || "Scheduled";
const teamName = (team) => team?.name || "TBC";

function TeamScore({ match, team }) {
  const innings = scoreFor(match, team);
  return <div>
    <strong>{teamName(team)}</strong>
    {innings
      ? <><b>{innings.runs}/{innings.wickets}</b><small>{innings.overs} overs</small></>
      : <b>—</b>}
  </div>;
}

const feeds = ["teams", "matches"];

export default function Fixtures() {
  const { isAdmin } = useAuth();
  const { teams = [], matches, failed, refreshing, refresh } = useTournament(feeds);
  const [form, setForm] = useState({ team1Id: "", team2Id: "", venue: "", scheduledAt: "", oversPerInnings: 20 });
  const [params, setParams] = useSearchParams();
  const side = params.get("team");
  const competition = params.get("competition") || "";
  const cups = [...new Set(matches?.map(match => match.cupName).filter(Boolean))];
  const day = params.get("date") || "";
  const search = params.get("q") || "";
  const opponent = side && params.get("opponent") !== side ? params.get("opponent") : null;
  const result = params.get("result") || "";
  const format = params.get("overs") || "";
  const formats = [...new Set(matches?.map(match => match.oversPerInnings))].sort((a, b) => a - b);
  const { saved, toggle, temporary } = useSavedMatches();
  const savedOnly = params.get("saved") === "1";
  const pending = isAdmin && params.get("pending") === "1";
  const ground = params.get("ground") || "";
  const grounds = [...new Set(matches?.map(match => match.venue?.trim()).filter(Boolean))].sort();
  const status = params.get("status");
  const filter = ["LIVE", "SCHEDULED", "COMPLETED"].includes(status) ? status : "ALL";
  const finish = filter === "COMPLETED" ? params.get("finish") : null;
  const stage = filter === "LIVE" ? params.get("stage") : null;
  const toss = filter === "SCHEDULED" ? params.get("toss") : null;
  function changeFilter(key, value) {
    const next = new URLSearchParams(params);
    if (key === "team" && (!value || value === opponent)) next.delete("opponent");
    if (key === "finish" && value) next.delete("result");
    if (key === "result") next.delete("finish");
    if (key === "status") {
      next.delete("pending");
      next.delete("result");
      next.delete("toss");
      next.delete("stage");
      next.delete("finish");
    }
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selectedTeams = teams.filter(team => [form.team1Id, form.team2Id].includes(String(team.id)));
  const shortSquads = selectedTeams.filter(team => team.players.length < 2);
  const clash = simultaneousFixture(matches || [], form);
  function prepareReturn(match) {
    const edited = form.team1Id || form.team2Id || form.venue || form.scheduledAt || Number(form.oversPerInnings) !== 20;
    if (edited && !window.confirm("Replace the details in the fixture form with the return fixture?")) return;
    setForm({
      team1Id: String(match.team2.id), team2Id: String(match.team1.id),
      venue: match.venue || "", scheduledAt: "", oversPerInnings: match.oversPerInnings,
    });
    setError("");
    setNotice("");
    document.getElementById("fixture-start")?.focus();
  }
  const schedule = async (event) => {
    event.preventDefault();
    if (saving || clash) return;
    if (form.team1Id === form.team2Id) { setError("Choose two different teams."); return; }
    setSaving(true); setError(""); setNotice("");
    try {
      const created = await api.createMatch({
        team1Id: Number(form.team1Id), team2Id: Number(form.team2Id),
        venue: form.venue, scheduledAt: form.scheduledAt ? (form.scheduledAt.length === 16 ? form.scheduledAt + ":00" : form.scheduledAt) : null,
        oversPerInnings: Number(form.oversPerInnings)
      });
      setForm({ team1Id: "", team2Id: "", venue: "", scheduledAt: "", oversPerInnings: 20 });
      setNotice(created.id); refresh();
    } catch (err) { setError(err.message || "Unable to schedule fixture"); }
    finally { setSaving(false); }
  };

  const { live, upcoming, results } = matchGroups(matches || []);
  const other = (matches || []).filter(m => !["LIVE", "INNINGS_BREAK", "SCHEDULED", "COMPLETED", "ABANDONED"].includes(m.status));
  const filtered = [...live, ...upcoming, ...results, ...other]
    .filter(match => !side || [match.team1, match.team2].some(team => String(team.id) === side))
    .filter(match => !side || !opponent || [match.team1, match.team2].some(team => String(team.id) === opponent))
    .filter(match => !competition || (competition === "league" ? !match.cupName : "cup:" + match.cupName === competition))
    .filter(match => filter !== "COMPLETED" || !result ||
      (result === "washout" ? match.status === "ABANDONED" :
        match.status === "COMPLETED" && (result === "tie" ? !match.winner : Boolean(match.winner))))
    .filter(match => !savedOnly || saved.includes(match.id))
    .filter(match => !pending || (match.status === "SCHEDULED" && (!match.venue?.trim() || !match.scheduledAt)))
    .filter(match => !finish || winMethod(match) === finish)
    .filter(match => !stage || (stage === "break" ? match.status === "INNINGS_BREAK"
      : match.status === "LIVE" && String(match.currentInnings) === stage))
    .filter(match => !toss || Boolean(match.tossWinner) === (toss === "done"))
    .filter(match => !format || String(match.oversPerInnings) === format)
    .filter(match => !ground || match.venue?.trim() === ground)
    .filter(match => matchesSearch(match, search)).filter((match) => filter === "ALL" || (filter === "LIVE" ? ["LIVE", "INNINGS_BREAK"].includes(match.status) : filter === "COMPLETED" ? results.includes(match) : match.status === filter));
  const days = [...new Set(filtered.map(fixtureDay).filter(Boolean))].sort();
  const today = fixtureDay({ scheduledAt: new Date().toISOString() });
  const previousDay = days.findLast(date => date < (day || today));
  const nextDay = days.find(date => date > (day || today));
  const visible = filtered.filter(match => !day || fixtureDay(match) === day);
  const record = side && opponent ? headToHead(visible, side) : null;
  return (
    <div className="page-stack">
      <div className="page-intro"><div><span className="section-kicker">MATCH DAY PLANNING</span><h2>Fixtures & results</h2><p>Browse the schedule, follow live games and open a match’s scorecard.</p></div><span className="count-pill">{matches?.length ?? "…"} {matches?.length === 1 ? "match" : "matches"}</span></div>
      {failed.length > 0 && <div role="alert" className="notice notice-error">
        Could not refresh {failed.join(" and ")}. <button className="button button-soft" disabled={refreshing} onClick={refresh}>Retry</button>
      </div>}
      {error && <div role="alert" className="notice notice-error">{error}</div>}
      {notice && <div className="notice notice-success" role="status">
        Fixture #{notice} scheduled.
        <Link className="button button-soft" to={"/matches/" + notice}>View fixture</Link>
        <Link className="button button-soft" to={"/scorer/" + notice}>Record the toss</Link>
      </div>}
      {isAdmin && <section className="surface-panel">
        <div className="panel-heading"><div><span className="section-kicker">ADMINISTRATION</span><h3>Create a fixture</h3></div><span className="panel-step">02 / SCHEDULE</span></div>
        {shortSquads.length > 0 && <p className="board-warning" role="status">
          {shortSquads.map(team => team.name).join(" and ")} need at least two players each before play.
          You can still schedule this match. <Link to="/teams">Manage squads</Link>
        </p>}
        {clash && <p className="board-warning" role="status">
          A team or the ground is already booked for this start time.
          <Link className="button button-soft" to={"/matches/" + clash.id}>Check fixture #{clash.id}</Link>
        </p>}
        <form className="fixture-form" onSubmit={schedule} aria-busy={saving}>
          {teams.length < 2 && !refreshing && !failed.includes("teams") && <p>
            Add at least two teams to schedule a match. <Link className="button button-soft" to="/teams">Manage teams</Link>
          </p>}
          <label>Team one<select aria-label="Team one" disabled={saving} required value={form.team1Id} onChange={(e) => setForm({ ...form, team1Id: e.target.value, team2Id: form.team2Id === e.target.value ? "" : form.team2Id })}><option value="">Select team</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
          <label>Team two<select aria-label="Team two" disabled={saving} required value={form.team2Id} onChange={(e) => setForm({ ...form, team2Id: e.target.value })}><option value="">Select team</option>{teams.map((team) => <option disabled={String(team.id) === form.team1Id} key={team.id} value={team.id}>{team.name}</option>)}</select></label>
          <label>Venue<input disabled={saving} value={form.venue} maxLength="180" onChange={(e) => setForm({ ...form, venue: e.target.value })} placeholder="Ground / venue" /></label>
          <label>Scheduled at<input id="fixture-start" disabled={saving} type="datetime-local" value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} /></label>
          <label>Overs per innings<input disabled={saving} type="number" required inputMode="numeric" min="1" max="50" value={form.oversPerInnings} onChange={(e) => setForm({ ...form, oversPerInnings: e.target.value })} /></label>
          <button className="button button-dark" disabled={saving || Boolean(clash) || teams.length < 2}>{saving ? "Scheduling…" : "Create fixture"} <span>＋</span></button>
          <div className="quota-options" role="group" aria-label="Common match lengths">
            {[5, 10, 20].map(overs => <button type="button" className="button button-soft" key={overs}
              disabled={saving} aria-pressed={Number(form.oversPerInnings) === overs}
              onClick={() => setForm({ ...form, oversPerInnings: overs })}>{overs} overs</button>)}
          </div>
        </form>
      </section>}

      <section className="content-section">
        <div className="section-heading"><div><span className="section-kicker">THE MATCH LIST</span><h2>{({ ALL: "All matches", LIVE: "In progress", SCHEDULED: "Upcoming matches", COMPLETED: "Results" })[filter]}</h2></div>
          <div className="filter-pills fixture-status" role="group" aria-label="Match status">{[["ALL", "All"], ["LIVE", "Live"], ["SCHEDULED", "Upcoming"], ["COMPLETED", "Results"]].map(([value, text]) => <button aria-pressed={filter === value} className={filter === value ? "selected" : ""} key={value} onClick={() => changeFilter("status", value === "ALL" ? "" : value)}>{text}</button>)}</div>
        </div>
        <div className="directory-filters" role="group" aria-label="Fixture filters">
          <input className="directory-search" aria-label="Search fixtures" type="search" placeholder="Team, ground, result or #" value={search} onChange={e=>changeFilter("q", e.target.value)} />
          {filter === "COMPLETED" && (
            <select className="directory-search" aria-label="Result type" value={result}
              onChange={event => changeFilter("result", event.target.value)}>
              <option value="">All results</option>
              <option value="winner">Decided matches</option>
              <option value="tie">Ties</option>
              <option value="washout">No result</option>
            </select>
          )}
          <label>Match date <input type="date" value={day} onChange={e => changeFilter("date", e.target.value)} /></label>
          <select className="directory-search" aria-label="Fixtures by team" value={side || ""}
            onChange={event => changeFilter("team", event.target.value)}>
            <option value="">All teams</option>
            {teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
          </select>
          {side && <select className="directory-search" aria-label="Fixtures against" value={opponent || ""}
            onChange={event => changeFilter("opponent", event.target.value)}>
            <option value="">All opponents</option>
            {teams.filter(team => String(team.id) !== side).map(team =>
              <option key={team.id} value={team.id}>{team.name}</option>)}
          </select>}
          {(cups.length > 0 || competition) && <select className="directory-search" aria-label="Fixture competition"
            value={competition} onChange={event => changeFilter("competition", event.target.value)}>
            <option value="">All competitions</option>
            <option value="league">League only</option>
            {cups.map(name => <option key={name} value={"cup:" + name}>{name}</option>)}
          </select>}
          {filter === "COMPLETED" && <select className="directory-search" aria-label="Winning method"
            value={finish || ""} onChange={event => changeFilter("finish", event.target.value)}>
            <option value="">All winning methods</option>
            <option value="defend">Target defended</option>
            <option value="chase">Successful chase</option>
          </select>}
          {filter === "LIVE" && <select className="directory-search" aria-label="Stage of play"
            value={stage || ""} onChange={event => changeFilter("stage", event.target.value)}>
            <option value="">All live matches</option>
            <option value="1">First innings</option>
            <option value="break">Innings break</option>
            <option value="2">Chase in progress</option>
          </select>}
          {filter === "SCHEDULED" && <select className="directory-search" aria-label="Toss status"
            value={toss || ""} onChange={event => changeFilter("toss", event.target.value)}>
            <option value="">All tosses</option>
            <option value="waiting">Awaiting the toss</option>
            <option value="done">Ready to start</option>
          </select>}
          {(format || formats.length > 1) && (
            <select className="directory-search" aria-label="Fixtures by overs" value={format}
              onChange={event => changeFilter("overs", event.target.value)}>
              <option value="">All formats</option>
              {formats.map(n => <option key={n} value={n}>{n} {n === 1 ? "over" : "overs"} per innings</option>)}
            </select>
          )}
          {(ground || grounds.length > 0) && <select className="directory-search" aria-label="Fixtures by ground"
            value={ground} onChange={event => changeFilter("ground", event.target.value)}>
            <option value="">All grounds</option>
            {ground && !grounds.includes(ground) && <option>{ground}</option>}
            {grounds.map(name => <option key={name}>{name}</option>)}
          </select>}
          {isAdmin && <button className="button button-soft" aria-pressed={pending} onClick={() => {
            const next = new URLSearchParams(params);
            if (pending) next.delete("pending");
            else {
              next.set("pending", "1");
              next.delete("date");
              next.delete("ground");
              next.delete("status");
              next.delete("result");
              next.delete("toss");
              next.delete("stage");
              next.delete("finish");
            }
            setParams(next, { replace: true });
          }}>{pending ? "Show all booking details" : "Missing time or ground"}</button>}
          <button className="button button-soft" aria-pressed={savedOnly}
            onClick={() => changeFilter("saved", savedOnly ? "" : "1")}>
            {savedOnly ? "Include other fixtures" : "Saved matches only"}
          </button>
          {(savedOnly || pending || format || ground || competition || side || day || search || filter !== "ALL") && <button className="button button-soft" onClick={() => {
              setParams({}, { replace: true });
            }}>Clear filters</button>}
        </div>
        {(day || days.length > 0) && <div className="fixture-days" role="group" aria-label="Browse match days">
          <button className="button button-soft" aria-pressed={day === today}
            onClick={() => changeFilter("date", today)}>Today</button>
          <button className="button button-soft" disabled={!previousDay}
            onClick={() => changeFilter("date", previousDay)}>Previous match day</button>
          <button className="button button-soft" onClick={() => changeFilter("date", "")}>All dates</button>
          <button className="button button-soft" disabled={!nextDay}
            onClick={() => changeFilter("date", nextDay)}>Next match day</button>
        </div>}
        {record && <button className="button button-soft" onClick={() => {
          const next = new URLSearchParams(params);
          next.set("team", opponent);
          next.set("opponent", side);
          setParams(next, { replace: true });
        }}>Swap teams</button>}
        {record && visible.length > 0 && (
          <p className="pair-record">
            <strong>{teams.find(team => String(team.id) === side)?.name} in these fixtures</strong>
            Won {record.won} · Lost {record.lost} · Tied {record.tied} · No result {record.noResult}
          </p>
        )}
        {side && opponent && side !== opponent && (
          <Link className="button button-soft" to={"/stats?" + new URLSearchParams({
            team: side, opponent, ...(day && { date: day }), ...(competition && { competition }),
            ...(ground && { venue: ground }), ...(format && { overs: format }),
            ...(filter === "COMPLETED" && { completed: "1" }),
          })}>Player rankings for this pairing</Link>
        )}
        {temporary && <p role="status">Saved matches are available only on this page.</p>}
        {!matches && refreshing && <p role="status">Loading fixtures…</p>}
        {matches && <><p className="fixture-count" role="status">{visible.length} {visible.length === 1 ? "match" : "matches"} shown</p>
        {!visible.length && day && filtered.length > 0 && (
          <button className="button button-soft" onClick={() => changeFilter("date", "")}>
            Show matches on other dates ({filtered.length})
          </button>
        )}
        {visible.length ? <div className="fixture-grid">{visible.map((match) => (
          <article className="fixture-card fixture-card-static" key={match.id}>
            {match.cupName && <Link className="cup-back" to={"/cup?name=" + encodeURIComponent(match.cupName)}>{match.cupName} · {roundName(match.cupSlot)}{match.cupAttempt > 1 ? " · Replay " + (match.cupAttempt - 1) : ""}</Link>}
            <div className="fixture-card-top"><span className={"status-badge " + (match.status === "LIVE" ? "is-live" : "")}>{match.status === "LIVE" ? <i /> : null}{label(match.status)}</span><span>Match #{match.id}</span></div>
            <p className="fixture-time">{startTime(match) == null ? "Time to be confirmed" :
              new Date(match.scheduledAt).toLocaleString("en-IN", {dateStyle:"medium",timeStyle:"short"})} · {match.oversPerInnings} {match.oversPerInnings === 1 ? "over" : "overs"}</p>
            {match.result && match.venue && <p className="fixture-time">{match.venue}</p>}
            {match.advancedTo && <Link className="cup-back" to={"/matches/" + match.advancedTo}>
              {match.winner ? "Next round" : "Replay"} · Match #{match.advancedTo}
            </Link>}
            {match.tossWinner && match.status === "SCHEDULED" && (
              <p className="fixture-chase">{match.tossWinner.name} won the toss and chose to {match.tossDecision === "BAT" ? "bat" : "bowl"}.</p>
            )}
            <div className="fixture-teams">
              <TeamScore match={match} team={match.team1} /><span>VS</span>
              <TeamScore match={match} team={match.team2} />
            </div>
            {chaseSummary(match) && <p className="fixture-chase">{chaseSummary(match)}</p>}
            <div className="fixture-card-foot">{match.result || match.venue || "Venue to be confirmed"} <span /></div>
            <div className="fixture-actions">
              <button className="button button-soft" aria-pressed={saved.includes(match.id)}
                aria-label={"Save match " + match.id} onClick={() => toggle(match.id)}>
                {saved.includes(match.id) ? "Saved" : "Save match"}
              </button>
              <Link className="button button-soft" to={"/matches/" + match.id}>Match centre ↗</Link>{isAdmin && !match.advancedTo && match.status !== "ABANDONED" && <Link className="button button-dark" to={"/scorer/" + match.id}>{match.status === "COMPLETED" ? "Correct result" : match.status === "SCHEDULED" && match.tossWinner ? "Start innings" : "Open scorer →"}</Link>}</div>
            {isAdmin && !match.cupName && ["COMPLETED", "ABANDONED"].includes(match.status) && (
              <button className="button button-soft" disabled={saving} onClick={() => prepareReturn(match)}>
                Plan return fixture
              </button>
            )}
            {isAdmin && <Reschedule match={match} matches={matches} onSaved={id => {
              setNotice(id);
              setError("");
              refresh();
            }} />}
          </article>
        ))}</div> : <div className="empty-panel">{savedOnly && !saved.length ? "Choose Include other fixtures, then select Save match." : "There are no matches in this filter."}</div>}</>}
      </section>
    </div>
  );
}
