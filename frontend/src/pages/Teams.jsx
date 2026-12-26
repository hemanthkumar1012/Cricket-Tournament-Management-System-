import { Link } from "react-router-dom";
import SquadEntry from "./SquadEntry";
import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";

import { roles } from "./squad";

export default function Teams() {
  const { isAdmin } = useAuth();
  const [ready, setReady] = useState(false);
  const [search, setSearch] = useState("");
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState({ name: "", shortName: "", captain: "" });
  const [roleFilter, setRoleFilter] = useState("");
  const [feedback, setFeedback] = useState({});
  const [playerForms, setPlayerForms] = useState({});
  const [drafts, setDrafts] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = async () => {
    setLoading(true);
    try { setTeams(await api.teams()); setFailed(false); }
    catch { setFailed(true); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const createTeam = async (event) => {
    event.preventDefault();
    setSaving(true); setError(""); setNotice("");
    try {
      if (!form.name.trim() || !form.captain.trim()) throw new Error("Enter the team and captain names.");
      await api.createTeam(form);
      setForm({ name: "", shortName: "", captain: "" });
      setSearch("");
      setReady(false);
      setRoleFilter("");
      setNotice("Team registered."); await load();
    } catch (err) { setError(err.message || "Unable to register team"); }
    finally { setSaving(false); }
  };

  const changePlayer = (teamId, key, value) => {
    setPlayerForms((current) => ({ ...current, [teamId]: { name: "", role: "BATTER", ...(current[teamId] || {}), [key]: value } }));
  };

  const addPlayer = async (event, teamId) => {
    event.preventDefault();
    const formValue = playerForms[teamId] || { name: "", role: "BATTER" };
    const report = message => setFeedback(previous => ({ ...previous, [teamId]: message }));
    if (!formValue.name.trim()) return report("Enter the player’s name.");
    report("");
    setSaving(true); setError(""); setNotice("");
    try {
      await api.addPlayer(teamId, { name: formValue.name.trim(), role: formValue.role });
      setPlayerForms((current) => ({ ...current, [teamId]: { name: "", role: "BATTER" } }));
      report(formValue.name.trim() + " joined the squad."); await load();
    } catch (err) { report(err.message || "Could not add the player."); }
    finally { setSaving(false); }
  };

  const term = search.trim().toLowerCase();
  const byRole = team => team.players.filter(player => !roleFilter || player.role === roleFilter);
  const visible = teams.filter(team => (!roleFilter || byRole(team).length) && (!ready || team.players.length < 2) && [team.name, team.shortName, team.captain, ...byRole(team).map(player => player.name)]
    .some(value => value?.toLowerCase().includes(term)));

  return (
    <div className="page-stack squad-directory">
      <div className="page-intro"><div><span className="section-kicker">COMPETITION ROSTERS</span><h2>Teams & squads</h2><p>Manage the sides competing in this tournament and their registered players.</p></div><span className="count-pill">{teams.length} {teams.length === 1 ? "team" : "teams"}</span></div>
      {loading && <p role="status">Loading squads…</p>}
      {failed && <p role="alert">Could not refresh the squads. <button className="button button-soft" onClick={load} disabled={loading}>Retry</button></p>}
      {error && <div role="alert" className="notice notice-error">{error}</div>}
      {notice && <div className="notice notice-success">{notice}</div>}
      {isAdmin && <section className="surface-panel">
        <div className="panel-heading"><div><span className="section-kicker">ADMINISTRATION</span><h3>Register a team</h3></div><span className="panel-step">01 / ROSTER</span></div>
        <form className="team-form" onSubmit={createTeam}>
          <label>Team name<input required maxLength="120" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Coastal Strikers" /></label>
          <label>Short name<input maxLength="12" value={form.shortName} onChange={(e) => setForm({ ...form, shortName: e.target.value })} placeholder="CS" /></label>
          <label>Captain<input required maxLength="120" value={form.captain} onChange={(e) => setForm({ ...form, captain: e.target.value })} placeholder="Captain name" /></label>
          <button className="button button-dark" disabled={saving}>{saving ? "Saving…" : "Add team"} <span>＋</span></button>
        </form>
      </section>}

      <section className="content-section">
        <div className="section-heading"><div><span className="section-kicker">REGISTERED SIDES</span><h2>Tournament roster</h2><p>Squads are used for opening batters, bowling changes and wicket replacements.</p></div></div>
        <div className="directory-filters" role="group" aria-label="Squad filters">
          <input className="directory-search" type="search" aria-label="Search squads" placeholder="Team, captain or player" value={search} onChange={e=>setSearch(e.target.value)} />
          <select className="directory-search" aria-label="Player role filter" value={roleFilter} onChange={e => setRoleFilter(e.target.value)}>
            <option value="">All roles</option>
            {roles.map(role => <option key={role} value={role}>{role.replaceAll("_", " ")}</option>)}
          </select>
          <button className="button button-soft" aria-pressed={ready} onClick={() => setReady(!ready)}>
            {ready ? "Show all squads" : "Fewer than two players"}
          </button>
          {(roleFilter || search || ready) && (
            <button className="button button-soft" onClick={() => {
              setRoleFilter("");
              setSearch("");
              setReady(false);
            }}>Clear filters</button>
          )}
        </div>
        {visible.length > 0 && <p role="status">
          Showing {visible.length} of {teams.length} {teams.length === 1 ? "team" : "teams"}
        </p>}
        {teams.length > 0 && !visible.length && <p role="status">No squad matches these filters.</p>}
        {teams.length ? <div className="team-grid">{visible.map((team) => (
          <article className="team-panel" key={team.id}>
            <div className="team-panel-top"><span className="team-number">{String(teams.indexOf(team) + 1).padStart(2, "0")}</span>
              <Link className="button button-soft" to={"/fixtures?team=" + team.id}>Team fixtures</Link>
              <span className="count-pill">{team.players?.length || 0} {team.players?.length === 1 ? "player" : "players"}</span></div>
            <h3>{team.name}</h3><p>Captain · {team.captain}</p>
            <Link className="team-rankings" to={"/stats?team=" + team.id}>
              Player rankings for {team.name}
            </Link>
            {team.players.length < 2 && <p>Needs {2 - team.players.length} more {team.players.length ? "player" : "players"} to start.</p>}
            <div className="squad-list">{byRole(team).map((player) => <div key={player.id}><span>{player.name}</span><small>{player.role.replaceAll("_", " ")}</small></div>)}
              {!team.players?.length && <small>No players added to this squad yet.</small>}
            </div>
            {isAdmin && <form className="player-form" onSubmit={(event) => addPlayer(event, team.id)}>
              <label className="sr-only" htmlFor={"player-" + team.id}>Player name</label>
              <input disabled={saving} id={"player-" + team.id} required maxLength="120" placeholder="New player name" value={(playerForms[team.id]?.name) || ""} onChange={(e) => changePlayer(team.id, "name", e.target.value)} />
              <label className="sr-only" htmlFor={"role-" + team.id}>Player role</label>
              <select disabled={saving} id={"role-" + team.id} value={(playerForms[team.id]?.role) || "BATTER"} onChange={(e) => changePlayer(team.id, "role", e.target.value)}>{roles.map((role) => <option key={role} value={role}>{role.replaceAll("_", " ")}</option>)}</select>
              <button disabled={saving} aria-label={"Add player to " + team.name}>＋</button>
            </form>}
            <div role="status">{feedback[team.id]}</div>
            {isAdmin && <SquadEntry team={team} text={drafts[team.id] || ""}
              setText={text => setDrafts(values => ({ ...values, [team.id]: text }))}
              onSaved={updated =>
              setTeams(rows => rows.map(row => row.id === updated.id ? updated : row))} />}
          </article>
        ))}</div> : !failed && !loading && <div className="empty-panel"><strong>No teams registered.</strong><span>Admins can add teams to start building the tournament.</span></div>}
      </section>
    </div>
  );
}
