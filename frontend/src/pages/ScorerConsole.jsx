import OverProgress from "./OverProgress";
import { describeBall } from "../lib/scoreFormat";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { chaseSummary } from "../matchday/chase";
import "./scorer.css";
import DismissalRuns, { dismissalScore, incomingEnd, validCompletedRuns } from "./DismissalRuns";
import { source } from "../lib/source";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";

const dismissals = ["BOWLED", "CAUGHT", "LBW", "RUN_OUT", "STUMPED", "HIT_WICKET"];
const teamName = (team) => team?.name || "Team";
const selectPlayers = (team) => (team?.players || []).filter((player) => player && player.id);

function bowlerLabel(player, innings) {
  const line = innings.bowlingCard?.find(item => item.playerId === player.id);
  return line ? player.name + " · " + line.wickets + "/" + line.runs + " (" + line.overs + " ov)" : player.name;
}

function batterLabel(player, innings) {
  const line = innings.battingCard?.find(item => item.playerId === player.id);
  return line ? player.name + " · " + line.runs + " (" + line.balls + ")" : player.name;
}

export default function ScorerConsole() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  return <ScoringSession key={id} id={id} isAdmin={isAdmin} />;
}

function ScoringSession({ id, isAdmin }) {
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [match, setMatch] = useState(null);
  const [tossWinnerId, setTossWinnerId] = useState("");
  const [tossDecision, setTossDecision] = useState("BAT");
  const [strikerId, setStrikerId] = useState("");
  const [nonStrikerId, setNonStrikerId] = useState("");
  const [bowlerId, setBowlerId] = useState("");
  const [extraRuns, setExtraRuns] = useState("1");
  const [noBallRuns, setNoBallRuns] = useState("0");
  const customExtras = extraRuns !== "1" || noBallRuns !== "0";
  const [commentary, setCommentary] = useState("");
  const wicketDialog = useRef(null);
  const [wicketOpen, setWicketOpen] = useState(false);
  const [dismissalType, setDismissalType] = useState("BOWLED");
  const [delivery, setDelivery] = useState("NONE");
  const [completed, setCompleted] = useState("0");
  const [playerOutId, setPlayerOutId] = useState("");
  const [editingToss, setEditingToss] = useState(false);
  const [error, setError] = useState("");
  const errorPanel = useRef(null);
  useEffect(() => {
    if (error && !wicketOpen) errorPanel.current?.focus();
  }, [error, wicketOpen]);

  const [stale, setStale] = useState(false);
  const [offline, setOffline] = useState(!source.practice && !navigator.onLine);
  const [locked, setLocked] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const applyMatch = useCallback((data) => {
    setMatch(data);
    const current = data.innings?.find((item) => item.number === data.currentInnings);
    setStrikerId(current?.strikerId ? String(current.strikerId) : "");
    setNonStrikerId(current?.nonStrikerId ? String(current.nonStrikerId) : "");
    setBowlerId(current?.bowlerId ? String(current.bowlerId) : "");
    setTossWinnerId(String(data.tossWinner?.id || data.team1?.id || ""));
    if (data.tossDecision) setTossDecision(data.tossDecision);
  }, []);

  useEffect(() => {
    let active = true;
    api.match(id)
      .then(data => { if (active) applyMatch(data); })
      .catch(err => { if (active) setError(err.message || "Unable to load match"); });
    return () => { active = false; };
  }, [id, applyMatch, loadAttempt]);

  useEffect(() => {
    if (wicketOpen) wicketDialog.current.showModal();
    else wicketDialog.current?.close();
  }, [wicketOpen]);

  useEffect(() => {
    if (!source.practice || !match || saving) return;
    let active = true;
    function checkOtherTab(event) {
      const key = source.personal ? "cricpulse.personal.v1" : "cricpulse.practice.v1";
      if (event.key !== key) return;
      api.match(id).then(latest => {
        if (!active || (latest.nextSequence === match.nextSequence && latest.advancedTo === match.advancedTo)) return;
        setStale(true);
        setWicketOpen(false);
        setEditingToss(false);
        setNotice("");
        setError("Another tab updated this match. Refresh the score before continuing.");
      }).catch(() => {
        if (active) setError("Could not check the score saved in another tab.");
      });
    }
    window.addEventListener("storage", checkOtherTab);
    return () => {
      active = false;
      window.removeEventListener("storage", checkOtherTab);
    };
  }, [id, match, saving]);

  useEffect(() => {
    if (source.practice || !match || saving || stale) return;
    let active = true;
    async function checkRevision() {
      if (document.hidden) return;
      try {
        const latest = await api.revision(id);
        if (!active || (latest.nextSequence === match.nextSequence && latest.advancedTo === match.advancedTo)) return;
        setStale(true);
        setWicketOpen(false);
        setEditingToss(false);
        setNotice("");
        setError("The score has changed. Refresh before continuing.");
      } catch {
        // Writes still check the expected revision if the server cannot answer this read.
      }
    }
    document.addEventListener("visibilitychange", checkRevision);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", checkRevision);
    };
  }, [id, match, saving, stale]);

  useEffect(() => {
    if (source.practice) return;
    function disconnect() {
      setOffline(true);
      setWicketOpen(false);
    }
    function reconnect() {
      setOffline(false);
      setStale(true);
      setNotice("");
      setError("Back online. Refresh the score before continuing.");
    }
    window.addEventListener("offline", disconnect);
    window.addEventListener("online", reconnect);
    return () => {
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("online", reconnect);
    };
  }, []);

  const secondInnings = match?.status === "INNINGS_BREAK";
  const current = useMemo(() => match?.innings?.find((item) => item.number === match.currentInnings) || null, [match]);
  const battingTeam = useMemo(() => {
    if (secondInnings) return current?.battingTeam || null;
    if (match?.status === "SCHEDULED" && match.tossWinner && !editingToss) {
      const decision = match.tossDecision || tossDecision;
      const firstChoice = decision === "BAT" ? match.tossWinner : (match.tossWinner.id === match.team1?.id ? match.team2 : match.team1);
      return firstChoice;
    }
    if (match?.status === "SCHEDULED" && tossWinnerId) {
      const winner = [match.team1, match.team2].find((team) => String(team.id) === String(tossWinnerId));
      return tossDecision === "BAT" ? winner : (winner?.id === match.team1?.id ? match.team2 : match.team1);
    }
    return current?.battingTeam || null;
  }, [match, tossWinnerId, tossDecision, secondInnings, current, editingToss]);
  const bowlingTeam = useMemo(() => {
    if (secondInnings) return current?.bowlingTeam || null;
    if (battingTeam) return battingTeam.id === match?.team1?.id ? match.team2 : match.team1;
    return null;
  }, [secondInnings, current, battingTeam, match]);
  const dismissed = new Set((current?.battingCard || [])
    .filter(line => line.howOut && line.howOut !== "not out")
    .map(line => line.playerId));
  const battingPlayers = selectPlayers(battingTeam).filter(player => !dismissed.has(player.id));
  const bowlingPlayers = selectPlayers(bowlingTeam).filter(player =>
    match?.status !== "LIVE" || current?.bowlerId || player.id !== current?.previousBowler);

  const updateMatch = async (promise, message, onSaved) => {
    setSaving(true); setNotice("");
    try {
      const data = await promise;
      applyMatch(data);
      onSaved?.(data);
      setError("");
      if (message) setNotice(message);
      return true;
    } catch (err) {
      if (err.status === 408 || err.status === 409 || err.message?.includes("score has changed")) {
        setStale(true);
        setWicketOpen(false);
        setEditingToss(false);
      }
      setError(err.message || "Could not save this delivery. Check the score before trying again.");
      return false;
    }
    finally { setSaving(false); }
  };

  const saveToss = async () => {
    if (!tossWinnerId) { setError("Choose the toss winner."); return; }
    const saved = await updateMatch(api.saveToss(id, { winnerTeamId: Number(tossWinnerId), decision: tossDecision }, match.nextSequence), "Toss saved. Choose the opening players.");
    if (saved) setEditingToss(false);
  };

  const startInnings = async () => {
    if (!strikerId || !nonStrikerId || !bowlerId) { setError("Select the striker, non-striker and bowler."); return; }
    if (strikerId === nonStrikerId) { setError("Select two different opening batters."); return; }
    if (match.status === "SCHEDULED" && !match.tossWinner) { setError("Save the toss before starting the match."); return; }
    await updateMatch(api.startMatch(id, { strikerId: Number(strikerId), nonStrikerId: Number(nonStrikerId), bowlerId: Number(bowlerId) }, match.nextSequence), "Innings started.");
  };

  function resetExtras() {
    setExtraRuns("1");
    setNoBallRuns("0");
  }

  function resetDelivery() {
    resetExtras();
    setCommentary("");
    setWicketOpen(false);
  }

  const submitBall = async (runsOffBat, extraType = "NONE", wicket = false, extrasInput = extraRuns) => {
    if (!strikerId || !nonStrikerId || !bowlerId) { setError("Choose the current batters and bowler before entering a ball."); return; }
    const extras = extraType === "NONE" ? 0 : Number(extrasInput);
    if (extraType !== "NONE" && (!Number.isInteger(extras) || extras < 1 || extras > 100)) {
      setError("Enter a whole number between 1 and 100 for extra runs.");
      return;
    }
    if (extraType === "NO_BALL" && runsOffBat && extras > 1) {
      setError("Enter only the no-ball penalty when recording runs off the bat.");
      return;
    }
    const payload = {
      strikerId: Number(strikerId), nonStrikerId: Number(nonStrikerId), bowlerId: Number(bowlerId),
      runsOffBat, extraType, extraRuns: extras, wicket,
      dismissalType: wicket ? dismissalType : null,
      playerOutId: wicket ? Number(playerOutId || strikerId) : null,
      commentary: commentary.trim() || null
    };
    const playerOut = battingPlayers.find(player => player.id === payload.playerOutId)?.name;
    const outcome = describeBall({ ...payload, playerOut, commentary: null });
    const saved = await updateMatch(api.recordBall(id, payload, match.nextSequence), "Recorded · " + outcome);
    if (saved) resetDelivery();
  };

  const submitWicket = async (event) => {
    event.preventDefault();
    if (invalidRunOut || reachesTarget || saving) return;
    if (!playerOutId) { setError("Choose the batter who is out."); return; }
    const score = dismissalScore(dismissalType, delivery, completed);
    await submitBall(score.runsOffBat, score.extraType, true, score.extraRuns);
  };

  const lastInnings = match?.innings?.findLast(item => item.lastBalls?.length);
  const undo = async () => {
    if (!lastInnings) return;
    const label = lastInnings.lastBalls.at(-1);
    const dismissal = lastInnings.partnerships?.at(-1)?.broken ? lastInnings.fallOfWickets?.at(-1) : null;
    const detail = dismissal ? "This restores " + dismissal.batter + " to the crease. " : "";
    const undoScope = lastInnings.number !== match.currentInnings && match.status === "LIVE"
      ? "This will remove the empty chase and reopen the first innings. " : "";
    if (!window.confirm(undoScope + detail + "Undo " + label + " from innings " + lastInnings.number +
      " at " + lastInnings.runs + "/" + lastInnings.wickets + "? The scorecard will be recalculated.")) return;
    if (await updateMatch(api.undoLastBall(id, match.nextSequence), "Last delivery undone.")) {
      resetDelivery();
    }
  };

  useEffect(() => {
    if (!strikerId || !nonStrikerId || !bowlerId || offline || locked || stale || customExtras || !shortcuts || saving || wicketOpen || error || match?.status !== "LIVE" || !isAdmin) return;
    function onKey(event) {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
          event.target.closest?.("input, select, textarea, [contenteditable]")) return;
      if (/^[0-6]$/.test(event.key)) submitBall(Number(event.key));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!isAdmin) return <div className="empty-panel">Administrator access is required.</div>;
  if (!match && !error) return <div className="empty-panel">Opening scorer console…</div>;
  if (!match) return <div className="page-stack">
    <div className="notice notice-error" role="alert">{error}
      <button className="button button-soft" onClick={() => {
        setError("");
        setLoadAttempt(value => value + 1);
      }}>Retry match</button>
    </div>
    <Link className="text-link" to="/fixtures">← Back to fixtures</Link>
  </div>;

  const team1Name = teamName(match.team1);
  const team2Name = teamName(match.team2);
  const needsSetup = match.status === "SCHEDULED" || match.status === "INNINGS_BREAK";
  const shortSquads = [match.team1, match.team2].filter(team => selectPlayers(team).length < 2);
  const openingLimit = Math.min(10, (battingTeam?.players?.length ?? 0) - 1);
  const dismissal = dismissalScore(dismissalType, delivery, completed);
  const minCompleted = ["BYE", "LEG_BYE"].includes(delivery) ? 1 : 0;
  const invalidRunOut = dismissalType === "RUN_OUT" && !validCompletedRuns(delivery, completed);
  const legalDismissal = !["WIDE", "NO_BALL"].includes(dismissal.extraType);
  const endsOver = legalDismissal && (current?.legalBalls + 1) % 6 === 0;
  const reachesTarget = !invalidRunOut && current?.target != null &&
    current.runs + dismissal.extraRuns + dismissal.runsOffBat >= current.target;
  const validExtras = Number.isInteger(Number(extraRuns)) && Number(extraRuns) >= 1 && Number(extraRuns) <= 100;
  const canRecordExtra = validExtras && !saving && strikerId && nonStrikerId && bowlerId;
  const invalidNoBall = Number(noBallRuns) > 0 && Number(extraRuns) > 1;
  const stand = current?.partnerships?.at(-1);
  const latestOver = current?.overScores?.at(-1);
  const figures = current?.bowlingCard?.find(line => String(line.playerId) === bowlerId);
  const selectedBowler = bowlingPlayers.find(player => String(player.id) === bowlerId);
  const activeBowler = current?.bowler || selectedBowler?.name;

  return (
    <div className="page-stack scorer-console">
      {match.cupName && <Link className="cup-back" to={"/cup?name="+encodeURIComponent(match.cupName)}>← {match.cupName} · View draw</Link>}
      <div className="page-intro"><div><span className="section-kicker">SCORER / MATCH #{match.id}</span><h2>Scorer console</h2><p>{team1Name} vs {team2Name} · {match.oversPerInnings} {match.oversPerInnings === 1 ? "over" : "overs"} per innings</p></div><Link to={"/matches/" + match.id} className="button button-soft">Public match centre ↗</Link></div>
      {offline && <p role="alert" className="notice notice-error">Scoring is paused while you are offline. No deliveries will be queued.</p>}
      {error && !wicketOpen && <div ref={errorPanel} tabIndex={-1} role="alert" className="notice notice-error">{error} <button type="button" className="button button-soft" disabled={saving} onClick={async () => {
        await updateMatch(api.match(id), "Score refreshed.", latest => {
          setStale(false);
          setEditingToss(false);
          if (latest.nextSequence !== match.nextSequence) resetDelivery();
        });
      }}>Refresh score</button></div>}
      {notice && <div role="status" className="notice notice-success">{notice}</div>}

      {!match.advancedTo && ["COMPLETED", "INNINGS_BREAK"].includes(match.status) && (
        <div className="scoring-footer">
          <button className="button button-soft" disabled={offline || saving || stale || !lastInnings} onClick={undo}>Undo last ball</button>
          <span>Correct the final delivery and recalculate the score.</span>
        </div>
      )}

      {match.status === "ABANDONED" && <p role="status" className="notice notice-success">{match.result}</p>}
      {needsSetup ? <section className="surface-panel setup-panel">
        <div className="panel-heading"><div><span className="section-kicker">{secondInnings ? "SECOND INNINGS" : "MATCH SETUP"}</span><h3>{secondInnings ? "Set the chase" : "Toss & opening players"}</h3></div><span className="panel-step">SCORER SETUP</span></div>
        {openingLimit > 0 && openingLimit < 10 && <p className="setup-check">
          {battingTeam.name} can lose {openingLimit} {openingLimit === 1 ? "wicket" : "wickets"} before they are all out.
        </p>}
        {!secondInnings && <div className="setup-fields">
          <label>Toss won by<select disabled={saving || (Boolean(match.tossWinner) && !editingToss)} value={tossWinnerId || (match.tossWinner ? String(match.tossWinner.id) : "")} onChange={(e) => setTossWinnerId(e.target.value)}><option value="">Select team</option>{[match.team1, match.team2].map((team) => <option key={team.id} value={team.id}>{teamName(team)}</option>)}</select></label>
          <label>Decision<select disabled={saving || (Boolean(match.tossWinner) && !editingToss)} value={tossDecision} onChange={(e) => setTossDecision(e.target.value)}><option value="BAT">Bat first</option><option value="BOWL">Bowl first</option></select></label>
          {match.tossWinner && !editingToss && <button className="button button-soft" disabled={offline || saving || stale} onClick={() => {
            setEditingToss(true);
            setStrikerId(""); setNonStrikerId(""); setBowlerId("");
          }}>Correct toss</button>}
          {editingToss && <button className="button button-soft" disabled={saving} onClick={() => {
            applyMatch(match);
            setEditingToss(false);
            setError("");
          }}>Keep saved toss</button>}
          {(!match.tossWinner || editingToss) && <button className="button button-dark" disabled={offline || saving || stale} onClick={saveToss}>Save toss →</button>}
          {match.tossWinner && !editingToss && <span className="notice notice-success">Toss recorded · {teamName(match.tossWinner)} chose to {match.tossDecision?.toLowerCase()}.</span>}
        </div>}
        <div className="setup-fields">
          <label>Striker<select disabled={saving || editingToss || !match.tossWinner} value={strikerId} onChange={(e) => setStrikerId(e.target.value)}><option value="">Choose batter</option>{battingPlayers.map((player) => <option disabled={String(player.id) === nonStrikerId} key={player.id} value={player.id}>{player.name} · {player.role.replaceAll("_", " ")}</option>)}</select></label>
          <label>Non-striker<select disabled={saving || editingToss || !match.tossWinner} value={nonStrikerId} onChange={(e) => setNonStrikerId(e.target.value)}><option value="">Choose batter</option>{battingPlayers.map((player) => <option disabled={String(player.id) === strikerId} key={player.id} value={player.id}>{player.name}</option>)}</select></label>
          <label>Opening bowler<select disabled={saving || editingToss || !match.tossWinner} value={bowlerId} onChange={(e) => setBowlerId(e.target.value)}><option value="">Choose bowler</option>{bowlingPlayers.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label>
        </div>
        {match.tossWinner && !editingToss && <p className="setup-check" role="status">
          {!strikerId || !nonStrikerId ? "Select both opening batters." :
            !bowlerId ? "Choose the opening bowler." : "Opening players selected."}
        </p>}
        <div className="opening-actions">
          <button type="button" className="button button-soft" disabled={saving || !strikerId || !nonStrikerId}
            onClick={() => { setStrikerId(nonStrikerId); setNonStrikerId(strikerId); }}>Swap openers</button>
          <button className="button button-lime" disabled={offline || stale || !strikerId || !nonStrikerId || !bowlerId || editingToss || saving || shortSquads.length > 0 || !battingTeam || !bowlingTeam || (!secondInnings && !match.tossWinner)} onClick={startInnings}>{saving ? "Starting…" : secondInnings ? "Start second innings" : "Start match"} →</button>
        </div>
        {battingTeam && bowlingTeam && <p className="delivery-summary">
          {teamName(battingTeam)} batting · {teamName(bowlingTeam)} bowling
          {secondInnings && current?.target ? " · Target " + current.target : ""}
        </p>}
        {!secondInnings && !match.cupName && <button className="button button-soft washout-action" disabled={offline || saving || stale} onClick={() => {
          if (window.confirm("Declare match #" + id + " a washout? Each side gets one point. This closes the fixture."))
            updateMatch(api.recordWashout(id, match.nextSequence), "Washout recorded.");
        }}>Declare washout</button>}
        {shortSquads.length > 0 && <p className="delivery-summary">Add at least two players to each of these teams before starting the match. {shortSquads.map(teamName).join(", ")} <Link className="button button-soft" to="/teams">Manage squads</Link></p>}
      </section> : match.status === "COMPLETED" ? <section className="score-hero"><span className="section-kicker">MATCH COMPLETED</span><h2>{match.result || "Final result"}</h2><Link className="button button-lime" to={"/matches/" + id}>View full scorecard →</Link></section> : null}

      {match.status === "LIVE" && current && <section className="surface-panel scoring-panel">
        <div className="scoring-topline"><div><span className="section-kicker">INNINGS {current.number} · LIVE SCORING</span><h3>{teamName(current.battingTeam)} <strong>{current.runs}/{current.wickets}</strong></h3><p>{current.overs} overs · CRR {current.legalBalls ? Number(current.currentRunRate).toFixed(2) : "—"}{current.target ? " · Target " + current.target : ""}</p></div><span className="status-badge is-live"><i /> LIVE</span></div>
        <div className="delivery-summary" aria-live="polite">
          <OverProgress innings={current} overs={match.oversPerInnings} selectedBowler={selectedBowler} />
          {chaseSummary(match) && <strong>{chaseSummary(match)}</strong>}
          <div className="batting-pair">
            {[strikerId, nonStrikerId].map((id, index) => {
              const player = battingPlayers.find(item => String(item.id) === String(id));
              if (!player) return null;
              const line = current.battingCard.find(item => item.playerId === player.id);
              return (
                <div key={player.id}>
                  <small>{index === 0 ? "On strike" : "Non-striker"}</small>
                  <strong>{player.name} · {line?.runs || 0} ({line?.balls || 0})</strong>
                  {line && <small>4s {line.fours} · 6s {line.sixes} · SR {line.balls ? Number(line.strikeRate).toFixed(2) : "—"}</small>}
                </div>
              );
            })}
          </div>
          {stand?.broken ? (
            <span>Last stand · {stand.runs} off {stand.balls} · {stand.first} and {stand.second}</span>
          ) : <span>Partnership · {current.partnershipRuns} off {current.partnershipBalls}
            {current.partnershipBalls > 0 && <> · {(current.partnershipRuns * 6 / current.partnershipBalls).toFixed(2)} per over</>}
          </span>}
          {stand?.firstBalls != null && !stand.broken && (
            <span>In this stand · {stand.first} {stand.firstRuns} ({stand.firstBalls})
              {" · "}{stand.second} {stand.secondRuns} ({stand.secondBalls})</span>
          )}
          {current.fallOfWickets?.length > 0 && (
            <span className="last-dismissal">
              Last wicket · {current.fallOfWickets.at(-1).batter} at {current.fallOfWickets.at(-1).score}/{current.wickets}
              {" in "}{current.fallOfWickets.at(-1).overs} overs
              {current.fallOfWickets.at(-1).overNumber && <Link className="button button-soft"
                to={"/matches/" + id + "?innings=" + current.number + "&over=" + current.fallOfWickets.at(-1).overNumber}>
                Review the wicket over
              </Link>}
            </span>
          )}
          {latestOver && <strong>
            {latestOver.legalBalls === 6 ? "Last over" : "This over"} · {latestOver.runs} {latestOver.runs === 1 ? "run" : "runs"}
            {" · "}{latestOver.wickets} {latestOver.wickets === 1 ? "wicket" : "wickets"}
            {latestOver.conceded != null && <> · Charged to bowler {latestOver.conceded}</>}
          </strong>}
          {latestOver?.dots != null && <span>
            {latestOver.bowler} · Dots {latestOver.dots} · Boundaries {latestOver.boundaries} · Extras {latestOver.extras}
          </span>}
          {figures && <span>Bowling · {figures.player} · {figures.wickets}/{figures.runs} in {figures.overs} overs</span>}
          {figures && <span>Maidens {figures.maidens} · Economy {figures.legalBalls ? Number(figures.economy).toFixed(2) : "—"}</span>}
          {figures?.dotBalls != null && <span>
            Dots {figures.dotBalls} · Wides {figures.wides} · No-balls {figures.noBalls}
              {figures.wideRuns != null && <> · Extras conceded {figures.wideRuns + figures.noBallExtras}</>}
          </span>}
          {current.previousBowler && !current.bowlerId && <span>
            Previous over · {current.bowlingTeam.players.find(player => player.id === current.previousBowler)?.name}
          </span>}
          {current.extras > 0 && <details className="scorer-extras">
            <summary>Extras · {current.extras}</summary>
            {current.extrasByType ? (
              <p>Wides {current.extrasByType.WIDE || 0} · No-balls {current.extrasByType.NO_BALL || 0}
                {" · Byes "}{current.extrasByType.BYE || 0} · Leg byes {current.extrasByType.LEG_BYE || 0}</p>
            ) : <p>The split is unavailable for this innings.</p>}
          </details>}
          {current.overScores?.length > 0 && (
            <span className="over-rate">
              Scoreless overs · {current.overScores.filter(over => over.legalBalls === 6 && over.runs === 0).length}
              {" · Maidens · "}{current.bowlingCard.reduce((sum, line) => sum + line.maidens, 0)}
              {" · Dot balls · "}{current.bowlingCard.reduce((sum, line) => sum + (line.dotBalls || 0), 0)}
            </span>
          )}
          {latestOver && <Link className="button button-soft" to={"/matches/" + id + "?innings=" + current.number + "&over=" + latestOver.number}>
            Check over {latestOver.number} in the scorecard
          </Link>}
          <span>Recent deliveries</span>
          <ol>{current.lastBalls?.map((label, index) => <li key={index}>{label}</li>)}</ol>
          {!current.lastBalls?.length && <span>Awaiting the first ball</span>}
        </div>
        <button type="button" className="button button-soft scorer-lock" disabled={saving}
          aria-pressed={locked} onClick={() => setLocked(!locked)}>
          {locked ? "Unlock scoring" : "Lock scoring"}
        </button>
        <fieldset className="score-entry" disabled={offline || locked || stale}>
          <legend className="sr-only">Record a delivery</legend>
        <div className="scoring-players">
          <label>Striker<select disabled={saving || Boolean(current?.strikerId)} value={strikerId} onChange={(e) => setStrikerId(e.target.value)}><option value="">Select batter</option>{battingPlayers.map((player) => <option disabled={String(player.id) === nonStrikerId} key={player.id} value={player.id}>{batterLabel(player, current)}</option>)}</select></label>
          <label>Non-striker<select disabled={saving || Boolean(current?.nonStrikerId)} value={nonStrikerId} onChange={(e) => setNonStrikerId(e.target.value)}><option value="">Select batter</option>{battingPlayers.map((player) => <option disabled={String(player.id) === strikerId} key={player.id} value={player.id}>{batterLabel(player, current)}</option>)}</select></label>
          <label>Bowler<select disabled={saving || Boolean(current?.bowlerId)} value={bowlerId} onChange={(e) => setBowlerId(e.target.value)}><option value="">Select bowler</option>{bowlingPlayers.map((player) => <option key={player.id} value={player.id}>{bowlerLabel(player, current)}</option>)}</select></label>
        </div>
        <div className="scoring-controls">
          <div className="control-heading">
            <span>RUNS OFF THE BAT</span>
            <button type="button" className="button button-soft" aria-pressed={shortcuts}
              onClick={() => setShortcuts(value => !value)}>
              Run keys 0–6 · {shortcuts ? "On" : "Off"}
            </button>
          </div>
          {(!strikerId || !nonStrikerId || !bowlerId) && <p className="next-player" role="status">
            {(!strikerId || !nonStrikerId) && "Select the incoming batter. "}
            {!bowlerId && "Select the next bowler."}
          </p>}
          <div className="run-buttons">{[0, 1, 2, 3, 4, 5, 6].map((runs) => <button key={runs} disabled={saving || !strikerId || !nonStrikerId || !bowlerId} onClick={() => submitBall(runs)} className={runs === 4 || runs === 6 ? "boundary" : ""}>{runs}</button>)}</div>
          <div className="control-heading"><span>EXTRAS & WICKETS</span><small>One scoring action per ball</small></div>
          <div className="extras-buttons">
            <button disabled={!canRecordExtra} onClick={() => submitBall(0, "WIDE")} aria-label="Wide">Wd</button>
            <button disabled={!canRecordExtra || invalidNoBall} onClick={() => submitBall(Number(noBallRuns), "NO_BALL")} aria-label="No-ball">Nb</button>
            <button disabled={!canRecordExtra} onClick={() => submitBall(0, "BYE")}>Bye</button>
            <button disabled={!canRecordExtra} onClick={() => submitBall(0, "LEG_BYE")} aria-label="Leg bye">LB</button>
            <button className="wicket-action" disabled={saving || !strikerId || !nonStrikerId || !bowlerId} onClick={() => { setError(""); setDelivery("NONE"); setCompleted("0"); setDismissalType("BOWLED"); setPlayerOutId(strikerId); setWicketOpen(true); }}>Wicket</button>
          </div>
          <p className="extras-preview" role="status">
            {validExtras
              ? "Wide +" + extraRuns + " · " + (invalidNoBall
                ? "Set extras to 1 for no-ball bat runs" : "No-ball +" + (Number(extraRuns) + Number(noBallRuns)))
              : "Enter extra runs from 1 to 100."}
          </p>
          {validExtras && current.runsNeeded != null && (
            <p className="extras-preview">
              {Number(extraRuns) >= current.runsNeeded
                ? "These extras will win the match."
                : !invalidNoBall && Number(extraRuns) + Number(noBallRuns) >= current.runsNeeded
                  ? "The no-ball and bat runs will win the match."
                  : "After a wide, " + (current.runsNeeded - Number(extraRuns)) + " more needed off " + current.ballsLeft + " balls."}
            </p>
          )}
          <div className="quick-extras" role="group" aria-label="Set extras without recording a ball">
            <span>Set extras</span>
            {[1, 2, 3, 4, 5].map(amount => (
              <button type="button" key={amount} disabled={saving} aria-label={"Set extras to " + amount}
                aria-pressed={extraRuns === String(amount)} onClick={() => setExtraRuns(String(amount))}>
                {amount}
              </button>
            ))}
          </div>
          {customExtras && shortcuts && <p role="status">Run keys are paused while you edit extras.</p>}
          {customExtras && <button className="button button-soft" disabled={saving} onClick={resetExtras}>
            Reset extras
          </button>}
          <div className="scoring-extras">
            <label>Extra runs (including penalty)<input disabled={saving} type="number" aria-invalid={!validExtras} inputMode="numeric" min="1" max="100" value={extraRuns} onChange={(e) => setExtraRuns(e.target.value)} /></label>
            <label>No-ball bat runs<select disabled={saving} value={noBallRuns} onChange={(e) => setNoBallRuns(e.target.value)}>{[0, 1, 2, 3, 4, 5, 6].map((runs) => <option key={runs} value={runs}>{runs}</option>)}</select></label>
            <label>Commentary (optional)<input disabled={saving} aria-describedby="note-room" maxLength="240" value={commentary} onChange={(e) => setCommentary(e.target.value)} placeholder="Describe the delivery…" />
              <small id="note-room" role="status">{commentary.length >= 210 && (
                commentary.length === 240 ? "Character limit reached." : (240 - commentary.length) + (commentary.length === 239 ? " character left" : " characters left")
              )}</small>
            </label>
          </div>
          {commentary && <div className="note-review">
            <span role="status">{240 - commentary.length} characters left</span>
            <button className="button button-soft" type="button" disabled={saving} onClick={() => setCommentary("")}>
              Clear note
            </button>
          </div>}
          <div className="scoring-footer"><button className="button button-soft" disabled={offline || saving || stale || !lastInnings} onClick={undo}>↶ Undo last ball</button><span>{saving ? "Saving delivery…" : activeBowler ? "Current bowler · " + activeBowler : "Select the next over’s bowler above"}</span></div>
        </div>
        </fieldset>
      </section>}

      <dialog ref={wicketDialog} className="wicket-modal" aria-label="Record a dismissal"
        onCancel={event => { event.preventDefault(); if (!saving) setWicketOpen(false); }}>
        <form onSubmit={submitWicket}>
        <div className="panel-heading"><div><span className="section-kicker">WICKET CONFIRMATION</span><h3>Record a dismissal</h3></div><button type="button" aria-label="Close dismissal" disabled={saving} className="modal-close" onClick={() => setWicketOpen(false)}>×</button></div>
        {commentary.trim() && <p className="wicket-note">Commentary · {commentary.trim()}</p>}
        {wicketOpen && error && <p role="alert">{error}</p>}
        <label>Dismissal type<select disabled={saving} value={dismissalType} onChange={(e) => {
          setDelivery("NONE");
          setCompleted("0");
          setDismissalType(e.target.value);
          if (e.target.value !== "RUN_OUT") setPlayerOutId(strikerId);
        }}>{dismissals.map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}</select></label>
        <label>Batter who is out<select disabled={saving || dismissalType !== "RUN_OUT"} value={playerOutId} onChange={(e) => setPlayerOutId(e.target.value)}><option value={strikerId}>{battingPlayers.find((p) => String(p.id) === strikerId)?.name || "Striker"}</option>{dismissalType === "RUN_OUT" && nonStrikerId && <option value={nonStrikerId}>{battingPlayers.find((p) => String(p.id) === nonStrikerId)?.name || "Non-striker"}</option>}</select></label>
        <DismissalRuns type={dismissalType} delivery={delivery} runs={completed}
          onDelivery={setDelivery} onRuns={setCompleted} />
        {reachesTarget && <p role="alert">
          The winning run ends the chase. Cancel this dismissal and record the runs without a wicket.
        </p>}
        {invalidRunOut && <p role="alert">Enter a whole number from {minCompleted} to 6 for completed runs.</p>}
        {!invalidRunOut && !reachesTarget && current && <p className="dismissal-preview" role="status">
          Score after dismissal · {current.runs + dismissal.runsOffBat + dismissal.extraRuns}/{current.wickets + 1}
          {current.wickets + 1 === current.wicketLimit ? " · All out"
            : !["WIDE", "NO_BALL"].includes(dismissal.extraType) && current.legalBalls + 1 === match.oversPerInnings * 6
              ? " · End of innings" : ""}
          {!legalDismissal && " · No legal ball used"}
          {current.wickets + 1 < current.wicketLimit && (!legalDismissal || current.legalBalls + 1 < match.oversPerInnings * 6) &&
            <> · Incoming batter will be the {incomingEnd(playerOutId === strikerId, completed, endsOver)}</>}
        </p>}
        <div className="modal-actions"><button type="button" disabled={saving} className="button button-soft" onClick={() => setWicketOpen(false)}>Cancel</button><button className="button button-dark" disabled={saving || invalidRunOut || reachesTarget}>Confirm wicket</button></div>
      </form></dialog>
    </div>
  );
}
