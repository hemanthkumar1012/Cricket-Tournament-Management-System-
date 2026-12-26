import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Trophy, Check } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import useTournament from "../matchday/useTournament";
import { matchGroups, scoreFor } from "../matchday/fixtures";
import { chaseSummary } from "../matchday/chase";
import { localTime, bracket, openingDraw, roundName } from "./draw";
import "./cup.css";

const feeds = ["teams", "matches"];
const publicFeeds = ["matches"];
const dateLabel = (value) =>
  new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

function Setup({ teams, matches, onSave, busy }) {
  const [ids, setIds] = useState([]);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  function selectTeams(next) {
    setIds(next);
    setPreview(null);
    setError("");
  }
  function review(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const body = {
      ...fields,
      name: fields.name.trim(),
      teamIds: ids,
      overs: Number(fields.overs),
      interval: Number(fields.interval),
    };
    try {
      setPreview({ body, games: openingDraw(body, teams, matches) });
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }
  const ready = teams.filter((t) => t.players.length >= 2);
  const size = [4, 8, 16].find(count => count >= ids.length);
  const missing = size - ids.length;
  return (
    <form className="cup-panel" onSubmit={review} onChange={() => {
      setPreview(null);
      setError("");
    }}>
      <h2>Register the teams</h2>
      <p>
        {ready.length} {ready.length === 1 ? "team is" : "teams are"} ready. Each team needs at least two players. Add the captain to the
        playing squad if they will play.
      </p>
      {ready.length < teams.length && (
        <details className="short-squads">
          <summary>Teams short of players ({teams.length - ready.length})</summary>
          {teams.filter(team => team.players.length < 2).map(team => (
            <p key={team.id}>{team.name} · Add {team.players.length ? "one player" : "two players"}</p>
          ))}
        </details>
      )}
      <Link to="/teams">Manage teams and players →</Link>
      {ready.length >= 4 && (
        <>
          <h2>Set the draw</h2>
          <div className="cup-fields">
            <label>
              Cup name
              <input name="name" maxLength={80} required placeholder="Inter-department Cup" />
            </label>
            <label>
              Ground
              <input name="venue" maxLength={180} required />
            </label>
            <label>
              First match
              <input name="start" type="datetime-local" required />
            </label>
            <label>
              Overs per innings
              <input name="overs" type="number" required min="1" max="50" defaultValue="5" />
            </label>
            <label>
              Minutes between starts
              <input name="interval" type="number" min="1" max="1440" required defaultValue="90" />
            </label>
          </div>
          <p>
            Select 4, 8 or 16 teams in draw order. The first two play each other, followed by the
            next pair. Allow enough time between matches.
          </p>
          <div className="cup-seeds">
            {ready.map((t) => {
              const index = ids.indexOf(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={index !== -1}
                  onClick={() => {
                    selectTeams(index < 0 ? [...ids, t.id] : ids.filter((id) => id !== t.id));
                  }}
                  disabled={busy || (ids.length === 16 && index < 0)}
                >
                  <b>{index < 0 ? "+" : index + 1}</b>
                  {t.name}
                </button>
              );
            })}
          </div>
          <div className="cup-links">
            <p role="status">
              {ids.length} selected · {missing
                ? "Select " + missing + " more for a draw of " + size
                : size / 2 + " opening fixtures · " + (size - 1) + " matches before replays"}
            </p>
            {ids.length > 0 && (
              <button type="button" onClick={() => selectTeams([])} disabled={busy}>
                Clear selection
              </button>
            )}
          </div>
          {ids.length > 1 && (
            <ol className="seed-order" aria-label="Draw order">
              {ids.map((id, index) => {
                const name = ready.find(team => team.id === id)?.name;
                function move(offset) {
                  const next = ids.slice();
                  next.splice(index, 1);
                  next.splice(index + offset, 0, id);
                  selectTeams(next);
                }
                return (
                  <li key={id}>
                    <span>{index + 1}. {name}</span>
                    <button type="button" aria-label={"Move " + name + " up"}
                      disabled={busy || index === 0} onClick={() => move(-1)}>↑</button>
                    <button type="button" aria-label={"Move " + name + " down"}
                      disabled={busy || index === ids.length - 1} onClick={() => move(1)}>↓</button>
                  </li>
                );
              })}
            </ol>
          )}
          {error && <p role="alert">{error}</p>}
          {!preview ? (
            <button disabled={busy || missing > 0}>Preview draw</button>
          ) : (
            <div className="cup-review">
              <h3>Opening fixtures · {preview.body.name}</h3>
              {preview.games.map((g) => (
                <p key={g.cupSlot}>
                  <b>
                    {g.team1.name} vs {g.team2.name}
                  </b>
                  <br />
                  {dateLabel(g.scheduledAt)} · {g.venue}
                </p>
              ))}
              <button type="button" disabled={busy} onClick={() => onSave(preview.body)}>
                Create cup
              </button>
            </div>
          )}
        </>
      )}
    </form>
  );
}

function Fixture({ item, isAdmin, onAdvance, busy }) {
  const { game, slot, parents, sources, history } = item;
  const teams = game ? [game.team1, game.team2] : parents.map((p) => p?.winner);
  const title = roundName(slot);
  const latestStart = Math.max(...sources.map(source => Date.parse(source.scheduledAt)));
  const earliest = Number.isFinite(latestStart)
    ? localTime(new Date((Math.floor(latestStart / 60000) + 1) * 60000))
    : undefined;
  return (
    <article className="cup-panel">
      <div className="cup-stage">
        {title} {game && " · #" + game.id}
        {game?.cupAttempt > 1 && " · Replay " + (game.cupAttempt - 1)}
      </div>
      {parents.some(Boolean) && (
        <div className="cup-links">
          {parents.filter(Boolean).map(parent => (
            <Link key={parent.id} to={"/matches/" + parent.id}>
              {roundName(parent.cupSlot)} · #{parent.id}
            </Link>
          ))}
        </div>
      )}
      {history.length > 0 && <div className="cup-links">{history.map((g) => (
        <Link key={g.id} to={"/matches/" + g.id}>
          Tied match #{g.id}
        </Link>
      ))}</div>}
      {teams.map((team, i) => {
        const card = game && scoreFor(game, team);
        return (
          <div className="cup-side" key={i}>
            <span>{team?.name || "Winner of " + roundName(slot * 2 + i)}</span>
            {card && (
              <strong>
                {card.runs}/{card.wickets} <small>({card.overs} ov)</small>
              </strong>
            )}
            {game?.winner?.id === team?.id && team && <Check aria-label="Winner" size={19} />}
          </div>
        );
      })}
      {game && (
        <>
          <p>
            {dateLabel(game.scheduledAt)} · {game.venue}
          </p>
          {chaseSummary(game) && <p className="cup-chase">{chaseSummary(game)}</p>}
          <strong>{game.result || game.status.replaceAll("_", " ")}</strong>
          <div className="cup-links">
            {isAdmin && game.status === "COMPLETED" && !game.advancedTo && (
              <Link to={"/scorer/" + game.id}>Correct result</Link>
            )}
            {game.advancedTo && <Link to={"/matches/" + game.advancedTo}>Next fixture #{game.advancedTo}</Link>}
            {isAdmin && game.status !== "COMPLETED" && (
              <Link to={"/scorer/" + game.id}>Score match</Link>
            )}
            <Link to={"/matches/" + game.id}>Scorecard</Link>
          </div>
        </>
      )}
      {isAdmin && sources.length > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fields = Object.fromEntries(new FormData(e.currentTarget));
            onAdvance({
              ...fields,
              matchIds: sources.map(m => m.id),
              expected: sources.map(m => m.nextSequence ?? m.events.length + 1),
            });
          }}
        >
          <p>
            {game ? "The match was tied. Schedule a replay." : "Both teams have qualified."}{" "}
            Scheduling locks the earlier results.
          </p>
          <label>
            Ground
            <input required name="venue" maxLength={180} pattern=".*\S.*" defaultValue={sources[0].venue} />
          </label>
          <label>
            Match start
            <input required name="start" type="datetime-local" min={earliest} />
            {earliest && <small>Earliest start · {dateLabel(earliest)}</small>}
          </label>
          <button disabled={busy}>
            {game ? "Schedule replay" : "Schedule " + title.toLowerCase()}
          </button>
        </form>
      )}
    </article>
  );
}

export default function Cup() {
  const { isAdmin } = useAuth();
  const { teams, matches, refresh, failed, refreshing } = useTournament(isAdmin ? feeds : publicFeeds);
  const [params, setParams] = useSearchParams();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const names = [...new Set(matches?.map((m) => m.cupName).filter(Boolean))];
  const selected = params.get("name") ?? names.at(-1) ?? "";
  const games = matches?.filter((m) => m.cupName === selected) || [];
  const { live, upcoming } = matchGroups(games);
  const featured = live.length ? live : upcoming.slice(0, 1);
  const rounds = bracket(games);
  const roundSize = Number(params.get("round"));
  const visibleRounds = rounds.some(round => round.length === roundSize)
    ? rounds.filter(round => round.length === roundSize)
    : rounds;
  const final = rounds.at(-1)?.[0].game;
  async function save(body) {
    setSaving(true);
    setError("");
    try {
      if (body.teamIds) {
        await api.createCup(body);
        setParams({ name: body.name });
      } else await api.advanceCup(body);
      refresh();
    } catch (e) {
      setError(e.message);
      window.scrollTo(0, 0);
    } finally {
      setSaving(false);
    }
  }
  const busy = saving || refreshing || failed.length > 0;
  return (
    <section className="cup">
      <header>
        <Trophy size={44} />
        <div>
          <span>Knockout tournament</span>
          <h1>{selected || "College Cup"}</h1>
          {final?.winner ? (
            <p role="status">Champions · {final.winner.name}</p>
          ) : (
            <p>
              {games.length
                ? games.filter((m) => m.status === "COMPLETED").length +
                  " matches completed · " +
                  games[0].oversPerInnings +
                  " overs per innings"
                : "Register squads, set the draw and score every round."}
            </p>
          )}
        </div>
      </header>
      {featured.length > 0 && (
        <nav className="cup-focus" aria-label="Follow the cup">
          {featured.map(match => (
            <Link key={match.id} to={"/matches/" + match.id}>
              <strong>{live.length ? "Live" : "Up next"} · {roundName(match.cupSlot)}</strong>
              <span>{match.team1.name} vs {match.team2.name}</span>
              <span>{chaseSummary(match) || dateLabel(match.scheduledAt)}</span>
            </Link>
          ))}
        </nav>
      )}
      {names.length > 0 && (
        <select
          aria-label="Choose cup"
          value={selected}
          onChange={(e) => {
            setParams({ name: e.target.value });
            setError("");
          }}
        >
          {names.map((name) => (
            <option key={name}>{name}</option>
          ))}
          {isAdmin && <option value="">+ New cup</option>}
        </select>
      )}
      {error && <p role="alert">{error}</p>}
      {failed.length > 0 && (
        <div role="alert">
          Could not refresh the draw. <button onClick={refresh}>Retry</button>
        </div>
      )}
      {failed.length > 0 && (!matches || (isAdmin && !teams)) ? null : (isAdmin && !teams) || !matches || (selected && !games.length && busy) ? (
        <p role="status">Loading the draw…</p>
      ) : selected && !games.length ? (
        <Link to="/cup">View available cups</Link>
      ) : !selected ? (
        isAdmin ? (
          <Setup {...{ teams, matches, busy }} onSave={save} />
        ) : (
          <p>The organiser has not published a draw yet.</p>
        )
      ) : (
        <>
          <div className="cup-links">
            <Link to={"/stats?competition=" + encodeURIComponent("cup:" + selected)}>Cup rankings</Link>
            <Link to={"/stats?metric=wickets&competition=" + encodeURIComponent("cup:" + selected)}>
              Leading wicket-takers
            </Link>
          </div>
          <div className="cup-links round-choice" role="group" aria-label="Show round">
            {[0, ...rounds.map(round => round.length)].map(size => (
              <button key={size} aria-pressed={size === (visibleRounds === rounds ? 0 : roundSize)}
                onClick={() => setParams(size ? { name: selected, round: size } : { name: selected })}>
                {({ 0: "All rounds", 1: "Final", 2: "Semi-finals", 4: "Quarter-finals", 8: "Round of 16" })[size]}
              </button>
            ))}
          </div>
          <div className="cup-rounds">
          {visibleRounds.map((round) => (
            <div key={round.length}>
              {round.map((item) => (
                <Fixture
                  key={item.game?.id ?? "slot" + item.slot}
                  {...{ item, isAdmin, busy }}
                  onAdvance={save}
                />
              ))}
            </div>
          ))}
          </div>
        </>
      )}
    </section>
  );
}
