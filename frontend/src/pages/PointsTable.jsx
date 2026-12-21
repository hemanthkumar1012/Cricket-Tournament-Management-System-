import { source } from "../lib/source";
import React, { useEffect, useState } from "react";
import "./league.css";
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
        if (active && request === revision) {
          setRows(data);
          setError("");
        }
      } catch (err) {
        if (active && request === revision) setError(err.message || "Unable to load standings");
      }
    };
    load();
    if (source.practice) {
      setConnection("Local scores");
      window.addEventListener("storage", load);
      return () => {
        active = false;
        window.removeEventListener("storage", load);
      };
    }
    const poll = () => {
      if (!active || timer) return;
      setConnection("Checking every 15 seconds");
      timer = window.setInterval(load, 15000);
    };
    if (!window.EventSource) {
      poll();
      return () => {
        active = false;
        clearInterval(timer);
      };
    }
    const stream = new EventSource(api.standingsStreamUrl());
    stream.onopen = () => {
      if (!active) return;
      clearInterval(timer);
      timer = null;
      setConnection("Live");
    };
    stream.addEventListener("standings", (event) => {
      try {
        if (active) {
          setRows(JSON.parse(event.data));
          revision++;
          setConnection("Live");
          setError("");
        }
      } catch {
        if (active) setError("Received an unreadable standings update");
      }
    });
    stream.onerror = poll;
    return () => {
      active = false;
      clearInterval(timer);
      stream.close();
    };
  }, []);

  return (
    <div className="page-stack league-points">
      <div className="page-intro">
        <div>
          <span className="section-kicker">LEAGUE RANKINGS</span>
          <h2>Points table</h2>
          <p>
            Only league matches count towards points. Cup results appear in the draw. Teams level on
            points are sorted by net run rate.
          </p>
        </div>
        <span className="connection-pill">
          <i /> {connection}
        </span>
      </div>
      {error && <div className="notice notice-error">{error}</div>}
      <section className="surface-panel standings-panel">
        <div className="panel-heading">
          <div>
            <span className="section-kicker">CURRENT STANDINGS</span>
            <h3>League table</h3>
          </div>
          <span className="panel-step">{rows.length} SIDES</span>
        </div>
        <ol className="mobile-points">
          {rows.map((row, index) => (
            <li key={row.teamId}>
              <strong>
                {index + 1}. {row.team}
              </strong>
              <b>{row.points} pts</b>
              <span>
                P {row.played} · W {row.won} · L {row.lost} · T/NR {row.tiedNoResult}
              </span>
              <span>NRR {Number(row.netRunRate).toFixed(3)}</span>
            </li>
          ))}
        </ol>
        {rows.length ? (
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
                {rows.map((row, index) => (
                  <tr key={row.teamId}>
                    <td>
                      <span className={"position-number " + (index === 0 ? "top" : "")}>
                        {index + 1}
                      </span>
                    </td>
                    <td>
                      <strong>{row.team}</strong>
                    </td>
                    <td>{row.played}</td>
                    <td>{row.won}</td>
                    <td>{row.lost}</td>
                    <td>{row.tiedNoResult}</td>
                    <td>{Number(row.netRunRate).toFixed(3)}</td>
                    <td>
                      <strong>{row.points}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-panel">
            Standings appear after the tournament has completed a match.
          </div>
        )}
      </section>
      <p className="table-note">
        P = played · W = won · L = lost · T/NR = tied or no result. A win earns two points and a tie
        or no result earns one. Net run rate uses the full over quota for an all-out innings.
      </p>
    </div>
  );
}
