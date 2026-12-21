import { source } from "../lib/source";
import React, { useEffect, useState } from "react";
import { api } from "../lib/api";

export default function PointsTable() {
  const [rows, setRows] = useState([]);
  const [connection, setConnection] = useState("Connecting");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let revision = 0;
    let timer;
    const load = async () => {
      if (document.hidden) return;
      const request = ++revision;
      try {
        const data = await api.standings();
        if (active && request === revision) { setRows(data); setError(""); }
      } catch (err) {
        if (active && request === revision) setError(err.message || "Unable to load standings");
      }
    };
    load();
    if(source.practice){
      setConnection("Local scores");
      window.addEventListener("storage",load);
      return ()=>{active=false;window.removeEventListener("storage",load)};
    }
    const poll = () => {
      if (!active || timer) return;
      setConnection("Checking every 15 seconds");
      timer = window.setInterval(load, 15000);
    };
    if (!window.EventSource) {
      poll();
      return () => { active = false; clearInterval(timer); };
    }
    const stream = new EventSource(api.standingsStreamUrl());
    stream.onopen = () => {
      if (!active) return;
      clearInterval(timer);
      timer = null;
      setConnection("Live");
    };
    stream.addEventListener("standings", (event) => {
      try { if (active) { setRows(JSON.parse(event.data)); revision++; setConnection("Live"); setError(""); } }
      catch { if (active) setError("Received an unreadable standings update"); }
    });
    stream.onerror = poll;
    return () => { active = false; clearInterval(timer); stream.close(); };
  }, []);

  return (
    <div className="page-stack">
      <div className="page-intro"><div><span className="section-kicker">LEAGUE RANKINGS</span><h2>Points table</h2><p>Rankings update after each result. Teams level on points are sorted by net run rate.</p></div><span className="connection-pill"><i /> {connection}</span></div>
      {error && <div className="notice notice-error">{error}</div>}
      <section className="surface-panel standings-panel">
        <div className="panel-heading"><div><span className="section-kicker">CURRENT STANDINGS</span><h3>League table</h3></div><span className="panel-step">{rows.length} SIDES</span></div>
        {rows.length ? <div className="table-scroll"><table className="standings-table">
          <thead><tr><th>Pos</th><th>Team</th><th>Played</th><th>Won</th><th>Lost</th><th>T / NR</th><th>NRR</th><th>Pts</th></tr></thead>
          <tbody>{rows.map((row, index) => <tr key={row.teamId}><td><span className={"position-number " + (index === 0 ? "top" : "")}>{index + 1}</span></td><td><strong>{row.team}</strong></td><td>{row.played}</td><td>{row.won}</td><td>{row.lost}</td><td>{row.tiedNoResult}</td><td>{Number(row.netRunRate).toFixed(3)}</td><td><strong>{row.points}</strong></td></tr>)}</tbody>
        </table></div> : <div className="empty-panel">Standings appear after the tournament has completed a match.</div>}
      </section>
      <p className="table-note">Points: win 2 · tie / no result 1 · loss 0. NRR uses runs per legal ball and the full quota when a side is all out.</p>
    </div>
  );
}
