import { Link } from "react-router-dom";
import React, { useState } from "react";
import { api } from "../lib/api";
import { localTime } from "../cup/draw";
import { simultaneousFixture, startTime } from "../matchday/fixtures";

export default function Reschedule({ match, matches, onSaved }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (match.cupName || match.status !== "SCHEDULED" || match.tossWinner) return null;
  if (!draft) return (
    <button className="button button-soft" onClick={() => setDraft({
      venue: match.venue || "",
      scheduledAt: startTime(match) == null ? "" : localTime(new Date(match.scheduledAt)),
      oversPerInnings: match.oversPerInnings,
      expected: match.nextSequence ?? 1,
    })}>Edit fixture</button>
  );

  const stale = draft.expected !== (match.nextSequence ?? 1);
  const original = startTime(match) == null ? "" : localTime(new Date(match.scheduledAt));
  const sameTime = draft.scheduledAt === original;
  const unchanged = sameTime && Number(draft.oversPerInnings) === match.oversPerInnings
    && draft.venue.trim() === (match.venue || "").trim();
  const clash = simultaneousFixture(matches.filter(item => item.id !== match.id), {
    ...draft, team1Id: match.team1.id, team2Id: match.team2.id,
  });
  async function save(event) {
    event.preventDefault();
    if (busy || stale || clash || unchanged) return;
    setBusy(true);
    try {
      const { expected, ...fields } = draft;
      fields.oversPerInnings = Number(draft.oversPerInnings);
      if (sameTime && match.scheduledAt) fields.scheduledAt = match.scheduledAt;
      await api.reschedule(match.id, fields, expected);
      setDraft(null);
      onSaved(match.id);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function field(name, type, label, limits = {}) {
    return <label>{label}
      <input required type={type} {...limits} value={draft[name]} disabled={busy}
        onChange={event => {
          setError("");
          setDraft({ ...draft, [name]: event.target.value });
        }} />
    </label>;
  }
  return (
    <form className="change-slot" onSubmit={save} aria-label={"Reschedule match " + match.id}>
      {field("venue", "text", "Ground", { maxLength: 180 })}
      {field("scheduledAt", "datetime-local", "Match start")}
      {field("oversPerInnings", "number", "Overs per innings", { min: 1, max: 50, inputMode: "numeric" })}
      {clash && <p role="status">This slot clashes with match #{clash.id}.
        {" "}<Link to={"/matches/" + clash.id} target="_blank" rel="noopener noreferrer">
          Check the booking in a new tab
        </Link>
      </p>}
      {stale && <p role="alert">This fixture has changed. Cancel and reopen it to see the latest booking.</p>}
      {error && <p role="alert">{error}</p>}
      <button className="button button-dark" disabled={busy || stale || !!clash || unchanged || !draft.scheduledAt || !draft.venue.trim()}>
        {busy ? "Saving…" : "Save schedule"}
      </button>
      <button type="button" className="button button-soft" disabled={busy}
        onClick={() => { setDraft(null); setError(""); }}>Cancel</button>
    </form>
  );
}
