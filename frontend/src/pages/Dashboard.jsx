import React from "react";
import { RefreshCw } from "lucide-react";
import Hero from "../matchday/Hero";
import Totals from "../matchday/Totals";
import MatchBoard from "../matchday/MatchBoard";
import Standings from "../matchday/Standings";
import useTournament from "../matchday/useTournament";
import { matchGroups } from "../matchday/fixtures";
import "../matchday/board.css";

export default function Dashboard() {
  const { matches, teams, standings, refresh, refreshing, failed } = useTournament();
  const groups = matchGroups(matches || []);

  function status(feed, items) {
    if (items) return null;
    return failed.includes(feed) ? "Could not load " + feed + "." : "Loading " + feed + "…";
  }

  return (
    <>
      <Hero live={groups.live} needsTeams={teams?.length < 2 && !matches?.length} />
      <Totals groups={groups} teams={teams} hasMatches={Boolean(matches)} />
      {failed.length > 0 && (
        <div className="board-warning" role="status">
          <span>Unable to refresh {failed.join(", ")}. Some information may be out of date.</span>
          <button onClick={refresh} disabled={refreshing}>
            <RefreshCw size={16} /> Retry
          </button>
        </div>
      )}
      <div className="matchday-grid">
        <MatchBoard groups={groups} status={status("matches", matches)} />
        <Standings rows={standings} status={status("standings", standings)} />
      </div>
    </>
  );
}
