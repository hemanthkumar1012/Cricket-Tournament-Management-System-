import React, { useState } from "react";
import { api } from "../lib/api";

export default function SquadEntry({ team, onSaved }) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const names = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const players = names.map(line => {
    const [name, role = "All rounder"] = line.split("|");
    return { name: name.trim(), role: role.trim().toUpperCase().replace(/[ -]+/g, "_") };
  });
  const invalid = players.findIndex((p, i) => !p.name || p.name.length > 120 ||
    names[i].split("|").length > 2 || !["BATTER", "BOWLER", "ALL_ROUNDER", "WICKET_KEEPER"].includes(p.role));

  async function save(event) {
    event.preventDefault();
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
      <p role="status">{invalid >= 0 ? "Check player " + (invalid + 1) + "." :
        players.length > 50 ? "Add up to 50 players at a time." : status}</p>
      <button className="button button-dark" disabled={busy || !players.length || invalid >= 0 || players.length > 50}>
        {busy ? "Saving…" : "Add " + players.length + (players.length === 1 ? " player" : " players")}
      </button>
    </form>
  </details>;
}
