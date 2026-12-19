import React from "react";
import { Users, Radio, CalendarDays, Flag } from "lucide-react";

export default function Totals({ groups, teams, hasMatches }) {
  const metrics = [
    [Radio, "Live now", hasMatches ? groups.live.length : null],
    [CalendarDays, "Upcoming", hasMatches ? groups.upcoming.length : null],
    [Flag, "Completed", hasMatches ? groups.results.length : null],
    [Users, "Teams", teams?.length],
  ];
  return (
    <dl className="league-totals">
      {metrics.map(([Icon, label, count]) => (
        <div key={label}>
          <dt>
            <Icon size={21} aria-hidden="true" />
            {label}
          </dt>
          <dd>{count ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
