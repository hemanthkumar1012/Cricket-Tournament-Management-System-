import { Link } from "react-router-dom";
import React from "react";
import { Users, Radio, CalendarDays, Flag } from "lucide-react";

export default function Totals({ groups, teams, hasMatches }) {
  const metrics = [
    [Radio, "Live now", "/fixtures?status=LIVE", hasMatches ? groups.live.length : null],
    [CalendarDays, "Upcoming", "/fixtures?status=SCHEDULED", hasMatches ? groups.upcoming.length : null],
    [Flag, "Results", "/fixtures?status=COMPLETED", hasMatches ? groups.results.length : null],
    [Users, "Teams", "/teams", teams?.length],
  ];
  return (
    <dl className="league-totals">
      {metrics.map(([Icon, label, url, count]) => (
        <div key={label}>
          <dt>
            <Icon size={21} aria-hidden="true" />
            <Link to={url}>{label}</Link>
          </dt>
          <dd>{count ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
