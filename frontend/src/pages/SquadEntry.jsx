import React, { useState } from "react";
import { parseSquad, repeatedNames, roles } from "./squad";
import { api } from "../lib/api";

export default function SquadEntry({ team, onSaved }) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const { players, errors } = parseSquad(text);

  const repeated = repeatedNames(players, team.players);
  async function save(event) {
    event.preventDefault();
    if (busy || errors.length || !players.length) return;
    setBusy(true);
    try {
      const updated = await api.addSquad(team.id, players);
      onSaved(updated);
      setText("");
      setStatus("Squad updated.");
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <details className="squad-entry">
    <summary>Add several players</summary>
    <form onSubmit={save}>
      <label>One player per line
        <textarea disabled={busy} rows={5} value={text} placeholder={"Anu | Batter\nRam | Bowler"}
          onChange={event => { setStatus(""); setText(event.target.value); }} />
      </label>
      <p>After the name, add | and a role (batter, bowler, wicket keeper or all rounder).
        A player without a role is added as an all rounder.</p>
      {players.length > 0 && (
        <ul className="squad-breakdown" aria-label="Players to add by role">
          {roles.map(role => {
            const count = players.filter(player => player.role === role).length;
            return count > 0 && <li key={role}>{role.toLowerCase().replaceAll("_", " ")} · {count}</li>;
          })}
        </ul>
      )}
      {repeated.length > 0 && (
        <p role="status">Repeated names · {repeated.join(", ")}. Check that these are different players before saving.</p>
      )}
      <div role="status">
        {errors.map(message => <p key={message}>{message}</p>)}
        {status}
      </div>
      <button className="button button-dark" disabled={busy || !players.length || errors.length > 0}>
        {busy ? "Saving…" : "Add " + players.length + (players.length === 1 ? " player" : " players")}
      </button>
    </form>
  </details>;
}
