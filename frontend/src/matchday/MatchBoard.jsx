import { Link, useSearchParams } from "react-router-dom";
import React, { useState } from "react";
import { Bookmark, Search } from "lucide-react";
import { matchesSearch } from "./fixtures";
import MatchRow from "./MatchRow";
import useSavedMatches from "./useSavedMatches";

const filters = ["All", "Live", "Upcoming", "Results", "Saved"];
const pageSize = 5;

export default function MatchBoard({ groups, status }) {
  const { saved, toggle, temporary } = useSavedMatches();
  const [params, setParams] = useSearchParams();
  const filter = filters.includes(params.get("view")) ? params.get("view") : "All";
  const query = params.get("q") || "";
  function update(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
    setLimit(pageSize);
  }
  const [limit, setLimit] = useState(pageSize);
  const all = [...groups.live, ...groups.upcoming, ...groups.results];
  const lists = {
    All: all,
    Live: groups.live,
    Upcoming: groups.upcoming,
    Results: groups.results,
    Saved: all.filter((m) => saved.includes(m.id)),
  };
  const matching = all.filter(match => matchesSearch(match, query));
  const ids = new Set(matching.map(match => match.id));
  const count = name => lists[name].filter(match => ids.has(match.id)).length;
  const matches = lists[filter].filter(match => ids.has(match.id));
  const fixtureParams = new URLSearchParams();
  if (query) fixtureParams.set("q", query);
  if (filter === "Saved") fixtureParams.set("saved", "1");
  const statusCode = { Live: "LIVE", Upcoming: "SCHEDULED", Results: "COMPLETED" }[filter];
  if (statusCode) fixtureParams.set("status", statusCode);
  return (
    <section className="match-board">
      <div className="board-heading">
        <h2>Match centre</h2>
        <label className="match-search">
          <Search size={16} />
          <input
            type="search"
            aria-label="Search by team, venue or match number"
            placeholder="Team, venue or #"
            value={query}
            onChange={(event) => {
              update("q", event.target.value);
            }}
          />
        </label>
      </div>
      <div className="board-filters" role="group" aria-label="Filter matches">
        {filters.map((name) => (
          <button
            key={name}
            aria-pressed={filter === name}
            onClick={() => {
              update("view", name === "All" ? "" : name);
            }}
          >
            {name === "Saved" && <Bookmark size={14} />} {name}
            {!status && <span aria-hidden="true">{count(name)}</span>}
          </button>
        ))}
      </div>
      {!status && <span className="board-count" role="status">
        Showing {Math.min(limit, matches.length)} of {matches.length} {matches.length === 1 ? "match" : "matches"}
      </span>}
      <Link className="fixture-search-link" to={"/fixtures?" + fixtureParams}>Open these fixtures</Link>
      {temporary && (
        <p role="status">Storage unavailable. Bookmarks will last until you leave this page.</p>
      )}
      {status ? (
        <p className="board-empty">{status}</p>
      ) : matches.length ? (
        matches
          .slice(0, limit)
          .map((match) => (
            <MatchRow
              key={match.id}
              match={match}
              saved={saved.includes(match.id)}
              onToggle={toggle}
            />
          ))
      ) : (
        <p className="board-empty" role="status">
          {query.trim()
            ? "No matches found. Try a different team or venue."
            : filter === "Saved"
              ? "Select the bookmark on a match to keep it here."
              : filter === "Live"
                ? "No matches are live right now."
                : "No matches in this view yet."}
        </p>
      )}
      {!status && query && !matches.length && (
        <button className="button button-soft" onClick={() => update("q", "")}>Clear search</button>
      )}
      {matches.length > limit && (
        <button className="show-matches" onClick={() => setLimit(limit + pageSize)}>
          Show more matches
        </button>
      )}
    </section>
  );
}
