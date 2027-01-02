package com.tournament.service;

import com.tournament.dto.ApiDtos.*;
import com.tournament.entity.*;
import com.tournament.repository.*;
import com.tournament.scoring.ScoringEngine;
import com.tournament.scoring.ScoringEngine.Score;
import com.tournament.realtime.RealtimeEventService;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.util.*;

@Service
public class MatchService {
    private final TeamRepository teams;
    private final MatchRepository matches;
    private final InningsRepository innings;
    private final BallEventRepository balls;
    private final PlayerRepository players;
    private final TeamService teamService;
    private final StandingsService standings;
    private final RealtimeEventService realtime;
    private final ScoringEngine engine = new ScoringEngine();

    public MatchService(TeamRepository teams, MatchRepository matches, InningsRepository innings,
                        BallEventRepository balls, PlayerRepository players, TeamService teamService,
                        StandingsService standings, RealtimeEventService realtime) {
        this.teams = teams;
        this.matches = matches;
        this.innings = innings;
        this.balls = balls;
        this.players = players;
        this.teamService = teamService;
        this.standings = standings;
        this.realtime = realtime;
    }

    @Transactional
    public MatchView create(MatchRequest request) {
        if (request.team1Id().equals(request.team2Id())) throw new IllegalArgumentException("A team cannot play itself");
        if (request.scheduledAt() != null && matches.countClashes(request.scheduledAt(),
                List.of(request.team1Id(), request.team2Id()), clean(request.venue())) > 0) {
            throw new IllegalArgumentException("A team or the ground is already booked for this start time.");
        }
        Team first = requireTeam(request.team1Id());
        Team second = requireTeam(request.team2Id());
        Match match = new Match();
        match.setTeam1(first);
        match.setTeam2(second);
        match.setVenue(clean(request.venue()));
        match.setScheduledAt(request.scheduledAt());
        match.setOversPerInnings(request.oversPerInnings() == null ? 20 : request.oversPerInnings());
        match.setStatus(MatchStatus.SCHEDULED);
        return view(matches.save(match));
    }

    @Transactional
    public MatchView reschedule(Long id, ScheduleRequest request, long expected) {
        Match match = checkScore(id, expected);
        if (match.getStatus() != MatchStatus.SCHEDULED || match.getTossWinner() != null || match.getCupName() != null) {
            throw new IllegalStateException("Only a league fixture awaiting the toss can be rescheduled.");
        }
        String venue = request.venue().strip();
        int overs = request.oversPerInnings() == null ? match.getOversPerInnings() : request.oversPerInnings();
        if (overs == match.getOversPerInnings() && request.scheduledAt().equals(match.getScheduledAt()) && venue.equals(match.getVenue())) {
            throw new IllegalArgumentException("Change the ground, start time or number of overs.");
        }
        var sides = List.of(match.getTeam1().getId(), match.getTeam2().getId());
        if (matches.countClashes(request.scheduledAt(), sides, venue, id) > 0) {
            throw new IllegalArgumentException("A team or the ground is already booked for this start time.");
        }
        match.setOversPerInnings(overs);
        match.setVenue(venue);
        match.setScheduledAt(request.scheduledAt());
        return publishSetup(match);
    }

    @Transactional
    public MatchView recordWashout(Long id, Long expected) {
        Match match = checkScore(id, expected);
        if (match.getCupName() != null || match.getStatus() != MatchStatus.SCHEDULED)
            throw new IllegalStateException("Only a league fixture awaiting play can be declared a washout.");
        match.setStatus(MatchStatus.ABANDONED);
        match.setResult("No result · Match abandoned before play");
        long sequence = match.getNextSequence();
        match.setNextSequence(sequence + 1);
        MatchView response = view(match);
        afterCommit(() -> {
            realtime.publishMatch(id, "snapshot", sequence, response);
            realtime.publishStandings(standings::calculate);
        });
        return response;
    }

    @Transactional
    public MatchView saveToss(Long matchId, TossRequest request) {
        return saveToss(matchId, request, null);
    }

    @Transactional
    public MatchView saveToss(Long matchId, TossRequest request, Long expected) {
        Match match = checkScore(matchId, expected);
        if (match.getStatus() != MatchStatus.SCHEDULED) throw new IllegalStateException("The toss can only be recorded before a match starts");
        Team winner = requireTeam(request.winnerTeamId());
        if (!sameTeam(match.getTeam1(), winner) && !sameTeam(match.getTeam2(), winner)) {
            throw new IllegalArgumentException("The toss winner must be one of the teams in this match");
        }
        match.setTossWinner(winner);
        match.setTossDecision(request.decision());
        return publishSetup(match);
    }

    @Transactional
    public MatchView start(Long matchId, StartMatchRequest request) {
        return start(matchId, request, null);
    }

    @Transactional
    public MatchView start(Long matchId, StartMatchRequest request, Long expected) {
        Match match = checkScore(matchId, expected);
        Innings current;
        if (match.getStatus() == MatchStatus.SCHEDULED) {
            if (players.countByTeam_Id(match.getTeam1().getId()) < 2
                    || players.countByTeam_Id(match.getTeam2().getId()) < 2) {
                throw new IllegalArgumentException("Add at least two players to each squad before starting.");
            }
            if (match.getTossWinner() == null || match.getTossDecision() == null) {
                throw new IllegalStateException("Record the toss before starting the match");
            }
            Team batting = match.getTossDecision() == TossDecision.BAT
                    ? match.getTossWinner()
                    : otherTeam(match, match.getTossWinner());
            current = new Innings();
            current.setMatch(match);
            current.setNumber(1);
            current.setBattingTeam(batting);
            current.setBowlingTeam(otherTeam(match, batting));
            match.setCurrentInnings(1);
            match.setStatus(MatchStatus.LIVE);
            innings.save(current);
        } else if (match.getStatus() == MatchStatus.INNINGS_BREAK) {
            current = innings.findByMatch_IdAndNumber(matchId, 2)
                    .orElseThrow(() -> new IllegalStateException("Second innings is not ready"));
            match.setCurrentInnings(2);
            match.setStatus(MatchStatus.LIVE);
        } else {
            throw new IllegalStateException("This match cannot be started in its current state");
        }
        Player striker = requirePlayerForTeam(request.strikerId(), current.getBattingTeam());
        Player nonStriker = requirePlayerForTeam(request.nonStrikerId(), current.getBattingTeam());
        Player bowler = requirePlayerForTeam(request.bowlerId(), current.getBowlingTeam());
        if (striker.getId().equals(nonStriker.getId())) throw new IllegalArgumentException("Striker and non-striker must be different players");
        current.setWicketLimit(wicketLimit(current.getBattingTeam()));
        current.setCurrentStriker(striker);
        current.setCurrentNonStriker(nonStriker);
        current.setCurrentBowler(bowler);
        return publishSetup(match);
    }

    private MatchView publishSetup(Match match) {
        long sequence = match.getNextSequence();
        match.setNextSequence(sequence + 1);
        MatchView snapshot = view(match);
        afterCommit(() -> realtime.publishMatch(match.getId(), "snapshot", sequence, snapshot));
        return snapshot;
    }

    @Transactional
    public MatchView recordBall(Long matchId, BallRequest request) {
        return recordBall(matchId, request, null);
    }

    @Transactional
    public MatchView recordBall(Long matchId, BallRequest request, Long expected) {
        Match match = checkScore(matchId, expected);
        if (match.getStatus() != MatchStatus.LIVE) throw new IllegalStateException("Ball entry is only allowed during a live innings");
        Innings current = innings.findByMatch_IdAndNumber(matchId, match.getCurrentInnings())
                .orElseThrow(() -> new EntityNotFoundException("Current innings was not found"));
        if (current.isCompleted()) throw new IllegalStateException("This innings is already complete");

        Player striker = requirePlayerForTeam(request.strikerId(), current.getBattingTeam());
        Player nonStriker = requirePlayerForTeam(request.nonStrikerId(), current.getBattingTeam());
        Player bowler = requirePlayerForTeam(request.bowlerId(), current.getBowlingTeam());
        if (striker.getId().equals(nonStriker.getId())) throw new IllegalArgumentException("Striker and non-striker must be different players");
        if (current.getCurrentStriker() != null && !current.getCurrentStriker().getId().equals(striker.getId())) {
            throw new IllegalArgumentException("Striker does not match the current batting position");
        }
        if (current.getCurrentNonStriker() != null && !current.getCurrentNonStriker().getId().equals(nonStriker.getId())) {
            throw new IllegalArgumentException("Non-striker does not match the current batting position");
        }
        if (current.getCurrentBowler() != null && !current.getCurrentBowler().getId().equals(bowler.getId())) {
            throw new IllegalArgumentException("Use the bowler selected for this over.");
        }
        validateBall(request, striker, nonStriker);
        if (request.wicket() && current.getTarget() != null
                && current.getRuns() + request.runsOffBat() + request.extraRuns() >= current.getTarget()) {
            throw new IllegalArgumentException("The winning run ends the match. Record the runs without a wicket.");
        }
        List<BallEvent> previous = balls.findByInnings_IdOrderBySequenceAsc(current.getId());
        Set<Long> dismissedPlayers = previous.stream()
                .filter(BallEvent::isWicket)
                .map(BallEvent::getPlayerOut)
                .filter(Objects::nonNull)
                .map(Player::getId)
                .collect(java.util.stream.Collectors.toSet());
        if (dismissedPlayers.contains(striker.getId()) || dismissedPlayers.contains(nonStriker.getId())) {
            throw new IllegalArgumentException("A dismissed batter cannot return to the crease in this innings");
        }
        BallEvent last = previous.isEmpty() ? null : previous.get(previous.size() - 1);
        int legalBefore = previous.stream().filter(b -> ScoringEngine.isLegal(b.getExtraType())).mapToInt(b -> 1).sum();
        int overNumber = legalBefore / 6 + 1;
        if (last != null) {
            ScoringEngine.validateBowlerForOver(last.getBowler(), bowler, last.getOverNumber() == overNumber);
        }

        BallEvent event = new BallEvent();
        event.setInnings(current);
        event.setMatchId(matchId);
        event.setSequence(match.getNextSequence());
        match.setNextSequence(match.getNextSequence() + 1);
        event.setOverNumber(overNumber);
        event.setBallInOver(legalBefore % 6 + 1);
        event.setStriker(striker);
        event.setNonStriker(nonStriker);
        event.setBowler(bowler);
        event.setRunsOffBat(request.runsOffBat());
        event.setExtraType(request.extraType());
        event.setExtraRuns(request.extraRuns());
        event.setWicket(request.wicket());
        event.setDismissalType(request.dismissalType());
        event.setPlayerOut(request.playerOutId() == null ? null : requirePlayerForTeam(request.playerOutId(), current.getBattingTeam()));
        event.setCommentary(clean(request.commentary()));
        balls.save(event);

        int runningExtras = request.extraRuns();
        if (request.extraType() == ExtraType.WIDE || request.extraType() == ExtraType.NO_BALL) {
            runningExtras = Math.max(0, runningExtras - 1);
        }
        int completedRuns = request.runsOffBat() + runningExtras;
        Player nextStriker = striker;
        Player nextNonStriker = nonStriker;
        int legalAfter = legalBefore + (ScoringEngine.isLegal(request.extraType()) ? 1 : 0);
        boolean overComplete = ScoringEngine.isLegal(request.extraType()) && legalAfter > 0 && legalAfter % 6 == 0;
        if (ScoringEngine.shouldSwapStrike(completedRuns, overComplete)) {
            nextStriker = nonStriker;
            nextNonStriker = striker;
        }
        if (request.wicket()) {
            if (event.getPlayerOut().getId().equals(nextStriker.getId())) nextStriker = null;
            else if (event.getPlayerOut().getId().equals(nextNonStriker.getId())) nextNonStriker = null;
        }
        current.setCurrentStriker(nextStriker);
        current.setCurrentNonStriker(nextNonStriker);
        current.setCurrentBowler(overComplete ? null : bowler);

        List<BallEvent> deliveries = new ArrayList<>(previous);
        deliveries.add(event);
        Score score = engine.calculate(current, deliveries, match.getOversPerInnings(), inningsLimit(current));
        applyScore(current, score);
        String eventType = "ball";
        boolean matchComplete = false;
        if (score.completed()) {
            current.setCompleted(true);
            if (current.getNumber() == 1) {
                createSecondInnings(match, current);
                match.setStatus(MatchStatus.INNINGS_BREAK);
                match.setCurrentInnings(2);
                eventType = "innings_complete";
            } else {
                finishMatch(match, current);
                matchComplete = true;
                eventType = "match_complete";
            }
        } else if (request.wicket()) {
            eventType = "wicket";
        } else if (overComplete) {
            eventType = "over_complete";
        }

        MatchView response = viewWithScore(match, current.getId(), deliveries, score);
        long sequence = event.getSequence();
        String publishedType = eventType;
        boolean standingsChanged = matchComplete && match.getCupName() == null;
        afterCommit(() -> {
            realtime.publishMatch(matchId, publishedType, sequence, response);
            if (standingsChanged) realtime.publishStandings(standings::calculate);
        });
        return response;
    }

    @Transactional
    public MatchView undoLastBall(Long matchId, Long expected) {
        Match match = checkScore(matchId, expected);
        if (match.getAdvancedTo() != null) {
            throw new IllegalStateException("This result is locked for fixture #" + match.getAdvancedTo() + ".");
        }
        if (match.getStatus() == MatchStatus.SCHEDULED || match.getStatus() == MatchStatus.ABANDONED) {
            throw new IllegalStateException("There are no balls to undo in this match");
        }
        Optional<BallEvent> latest = balls.findTopByMatchIdOrderBySequenceDesc(matchId);
        if (latest.isEmpty()) throw new IllegalStateException("There is no ball to undo");
        BallEvent removed = latest.get();
        Innings affected = removed.getInnings();
        affected.setCurrentStriker(removed.getStriker());
        affected.setCurrentNonStriker(removed.getNonStriker());
        boolean startsOver = removed.getOverNumber() > 1 && removed.getBallInOver() == 1;
        affected.setCurrentBowler(removed.getBowler());
        boolean wasCompleted = match.getStatus() == MatchStatus.COMPLETED;
        balls.delete(removed);
        balls.flush();
        balls.findTopByInnings_IdOrderBySequenceDesc(affected.getId()).ifPresent(previous -> {
            if (startsOver && previous.getOverNumber() < removed.getOverNumber()) {
                affected.setCurrentBowler(null);
            }
            // The incoming batter was chosen for the delivery that has just been undone.
            if (previous.isWicket()) {
                Long survivor = previous.getPlayerOut().getId().equals(previous.getStriker().getId())
                        ? previous.getNonStriker().getId() : previous.getStriker().getId();
                if (survivor.equals(removed.getStriker().getId())) affected.setCurrentNonStriker(null);
                else affected.setCurrentStriker(null);
            }
        });

        List<Innings> matchInnings = innings.findByMatch_IdOrderByNumberAsc(matchId);
        List<BallEvent> remaining = balls.findByInnings_IdOrderBySequenceAsc(affected.getId());
        Score corrected = engine.calculate(affected, remaining, match.getOversPerInnings(), inningsLimit(affected));
        applyScore(affected, corrected);
        affected.setCompleted(corrected.completed());

        Innings first = matchInnings.getFirst();
        Innings second = matchInnings.size() > 1 ? matchInnings.get(1) : null;
        if (!first.isCompleted() && second != null
                && !balls.existsByInnings_Id(second.getId())) {
            innings.delete(second);
            second = null;
        }

        match.setWinner(null);
        match.setResult(null);
        if (second == null) {
            match.setCurrentInnings(1);
            match.setStatus(first.isCompleted() ? MatchStatus.INNINGS_BREAK : MatchStatus.LIVE);
        } else {
            match.setCurrentInnings(2);
            match.setStatus(second.isCompleted() ? MatchStatus.COMPLETED : MatchStatus.LIVE);
            if (second.isCompleted()) finishMatch(match, second);
        }

        long undoSequence = match.getNextSequence();
        match.setNextSequence(undoSequence + 1);
        MatchView response = viewWithScore(match, affected.getId(), remaining, corrected);
        boolean standingsChanged = match.getCupName() == null
                && (wasCompleted || match.getStatus() == MatchStatus.COMPLETED);
        afterCommit(() -> {
            realtime.publishMatch(matchId, "undo", undoSequence, response);
            if (standingsChanged) realtime.publishStandings(standings::calculate);
        });
        return response;
    }

    @Transactional(readOnly = true)
    public List<MatchView> findAll() {
        Map<Long, TeamView> squads = teamService.findAll().stream()
                .collect(java.util.stream.Collectors.toMap(TeamView::id, side -> side));
        var byMatch = innings.findAll().stream().collect(java.util.stream.Collectors.groupingBy(
                inn -> inn.getMatch().getId()));
        var byInnings = balls.findAllByOrderByInnings_IdAscSequenceAsc().stream()
                .collect(java.util.stream.Collectors.groupingBy(event -> event.getInnings().getId()));
        return matches.findAll().stream()
                .sorted(Comparator.comparing(Match::getScheduledAt, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(Match::getId))
                .map(match -> view(match, squads, byMatch.getOrDefault(match.getId(), List.of()),
                        inn -> inningsView(inn, squads, byInnings.getOrDefault(inn.getId(), List.of()), null))).toList();
    }

    @Transactional(readOnly = true)
    public MatchView findById(Long id) {
        return view(requireMatch(id));
    }

    @Transactional(readOnly = true)
    public ScoreRevision revision(Long id) {
        Match match = requireMatch(id);
        return new ScoreRevision(match.getNextSequence(), match.getAdvancedTo());
    }

    @Transactional(readOnly = true)
    public CommentaryView commentary(Long matchId, Integer number, Integer over) {
        return commentary(matchId, number, over, null);
    }

    @Transactional(readOnly = true)
    public CommentaryView commentary(Long matchId, Integer number, Integer over, Long before) {
        if (before != null && (number == null || over != null || before < 1)) {
            throw new IllegalArgumentException("Choose an innings and a positive delivery number to read earlier balls.");
        }
        Match match = requireMatch(matchId);
        if (number != null && (number < 1 || number > 2)) {
            throw new IllegalArgumentException("Choose innings 1 or 2.");
        }
        if (over != null) {
            if (number == null || over < 1 || over > match.getOversPerInnings()) {
                throw new IllegalArgumentException("Choose an innings and an over within the match limit.");
            }
            var events = balls.findByMatchIdAndInnings_NumberAndOverNumberOrderBySequenceDesc(matchId, number, over);
            return new CommentaryView(events.stream().map(this::ballView).toList(), false);
        }
        List<BallEvent> all = number == null ? balls.findTop100ByMatchIdOrderBySequenceDesc(matchId)
                : balls.findTop101ByMatchIdAndInnings_NumberAndSequenceLessThanOrderBySequenceDesc(
                        matchId, number, before == null ? Long.MAX_VALUE : before);
        return new CommentaryView(all.stream().limit(100).map(this::ballView).toList(), all.size() > 100);
    }

    @Transactional(readOnly = true)
    public List<BallEvent> eventsAfter(Long matchId, long lastSequence) {
        requireMatch(matchId);
        return balls.findByMatchIdAndSequenceGreaterThanOrderBySequenceAsc(matchId, lastSequence);
    }

    private Match checkScore(Long id, Long expected) {
        Match match = matchForUpdate(id);
        if (expected != null && match.getNextSequence() != expected) {
            throw new IllegalStateException("The score has changed. Refresh the score before continuing.");
        }
        return match;
    }

    private Match matchForUpdate(Long id) {
        return matches.findForUpdate(id)
                .orElseThrow(() -> new EntityNotFoundException("Match " + id + " was not found"));
    }

    private Match requireMatch(Long id) {
        return matches.findById(id).orElseThrow(() -> new EntityNotFoundException("Match " + id + " was not found"));
    }

    private Team requireTeam(Long id) {
        return teams.findById(id).orElseThrow(() -> new EntityNotFoundException("Team " + id + " was not found"));
    }

    private Player requirePlayerForTeam(Long id, Team team) {
        Player player = players.findById(id).orElseThrow(() -> new EntityNotFoundException("Player " + id + " was not found"));
        if (!player.getTeam().getId().equals(team.getId())) throw new IllegalArgumentException("Selected player is not part of " + team.getName());
        return player;
    }

    private Team otherTeam(Match match, Team team) {
        return sameTeam(match.getTeam1(), team) ? match.getTeam2() : match.getTeam1();
    }

    private boolean sameTeam(Team first, Team second) {
        return first != null && second != null && first.getId().equals(second.getId());
    }

    private void validateBall(BallRequest request, Player striker, Player nonStriker) {
        ExtraType type = request.extraType();
        if ((type == ExtraType.WIDE || type == ExtraType.NO_BALL) && request.extraRuns() < 1) {
            throw new IllegalArgumentException("A wide or no-ball must include at least one extra run");
        }
        if (type == ExtraType.NO_BALL && request.runsOffBat() > 0 && request.extraRuns() > 1) {
            throw new IllegalArgumentException("Enter only the no-ball penalty when recording runs off the bat.");
        }
        if (type == ExtraType.WIDE && request.runsOffBat() != 0) {
            throw new IllegalArgumentException("Runs off the bat cannot be recorded on a wide");
        }
        if ((type == ExtraType.BYE || type == ExtraType.LEG_BYE) && request.runsOffBat() != 0) {
            throw new IllegalArgumentException("Byes and leg byes must be entered as extras");
        }
        if ((type == ExtraType.BYE || type == ExtraType.LEG_BYE) && request.extraRuns() < 1) {
            throw new IllegalArgumentException("Byes and leg byes must include at least one extra run");
        }
        if (type == ExtraType.NONE && request.extraRuns() != 0) {
            throw new IllegalArgumentException("Choose an extra type before recording extras");
        }
        if (request.wicket()) {
            if (request.dismissalType() == null || request.playerOutId() == null) {
                throw new IllegalArgumentException("Choose a dismissal type and the dismissed batter");
            }
            if (!request.playerOutId().equals(striker.getId()) && !request.playerOutId().equals(nonStriker.getId())) {
                throw new IllegalArgumentException("The dismissed player must be one of the two batters at the crease");
            }
            if (request.dismissalType() != DismissalType.RUN_OUT) {
                if (!request.playerOutId().equals(striker.getId())) {
                    throw new IllegalArgumentException("Only a run-out can dismiss the non-striker");
                }
                if (request.runsOffBat() != 0 || type == ExtraType.BYE || type == ExtraType.LEG_BYE
                        || (type == ExtraType.WIDE && request.extraRuns() > 1)) {
                    throw new IllegalArgumentException("Only a run-out can include completed runs");
                }
            }
            if (type == ExtraType.NO_BALL && request.dismissalType() != DismissalType.RUN_OUT) {
                throw new IllegalArgumentException("A no-ball can only result in a run-out dismissal");
            }
            if (type == ExtraType.WIDE && request.dismissalType() != DismissalType.RUN_OUT
                    && request.dismissalType() != DismissalType.STUMPED
                    && request.dismissalType() != DismissalType.HIT_WICKET) {
                throw new IllegalArgumentException("For a wide, choose run-out, stumped or hit wicket.");
            }
        } else if (request.dismissalType() != null || request.playerOutId() != null) {
            throw new IllegalArgumentException("Dismissal details are only valid when a wicket is recorded");
        }
    }

    private int wicketLimit(Team battingTeam) {
        long count = players.countByTeam_Id(battingTeam.getId());
        return ScoringEngine.wicketLimit(count);
    }

    private int inningsLimit(Innings innings) {
        return innings.getWicketLimit() == null ? wicketLimit(innings.getBattingTeam()) : innings.getWicketLimit();
    }

    private void applyScore(Innings inn, Score score) {
        inn.setRuns(score.runs());
        inn.setWickets(score.wickets());
        inn.setExtras(score.extras());
        inn.setLegalBalls(score.legalBalls());
    }

    private void createSecondInnings(Match match, Innings first) {
        if (innings.findByMatch_IdAndNumber(match.getId(), 2).isPresent()) return;
        Innings second = new Innings();
        second.setMatch(match);
        second.setNumber(2);
        second.setBattingTeam(first.getBowlingTeam());
        second.setBowlingTeam(first.getBattingTeam());
        second.setTarget(first.getRuns() + 1);
        innings.save(second);
    }

    private void finishMatch(Match match, Innings second) {
        Innings first = innings.findByMatch_IdAndNumber(match.getId(), 1)
                .orElseThrow(() -> new IllegalStateException("First innings was not found"));
        match.setStatus(MatchStatus.COMPLETED);
        int wicketsLeft = Math.max(0, inningsLimit(second) - second.getWickets());
        ScoringEngine.MatchResult outcome = engine.calculateMatchResult(
                first.getBattingTeam(), first.getRuns(), second.getBattingTeam(), second.getRuns(), wicketsLeft);
        match.setWinner(outcome.winner());
        match.setResult(outcome.result());
    }

    private MatchView view(Match match) {
        return viewWithScore(match, null, List.of(), null);
    }

    private MatchView viewWithScore(Match match, Long changedId, List<BallEvent> deliveries, Score score) {
        Map<Long, TeamView> sides = Map.of(
                match.getTeam1().getId(), teamService.findById(match.getTeam1().getId()),
                match.getTeam2().getId(), teamService.findById(match.getTeam2().getId()));
        return view(match, sides, innings.findByMatch_IdOrderByNumberAsc(match.getId()),
                inn -> inn.getId().equals(changedId)
                        ? inningsView(inn, sides, deliveries, score)
                        : inningsView(inn, sides, balls.findByInnings_IdOrderBySequenceAsc(inn.getId()), null));
    }

    private MatchView view(Match match, Map<Long, TeamView> sides, List<Innings> records,
                           java.util.function.Function<Innings, InningsView> renderInnings) {
        List<InningsView> inningViews = records.stream().sorted(Comparator.comparingInt(Innings::getNumber))
                .map(renderInnings).toList();
        return new MatchView(match.getId(), sides.get(match.getTeam1().getId()),
                sides.get(match.getTeam2().getId()), match.getVenue(), match.getScheduledAt(),
                match.getOversPerInnings(),
                match.getTossWinner() == null ? null : sides.get(match.getTossWinner().getId()),
                match.getTossDecision(), match.getStatus(), match.getCurrentInnings(),
                match.getResult(), match.getWinner() == null ? null : sides.get(match.getWinner().getId()),
                inningViews, match.getCupName(), match.getCupSlot(), match.getCupAttempt(), match.getAdvancedTo(), match.getNextSequence());
    }

    private InningsView inningsView(Innings inn, Map<Long, TeamView> sides, List<BallEvent> events, Score calculated) {
        Long previousBowler = inn.getCurrentBowler() == null && !events.isEmpty()
                ? events.getLast().getBowler().getId() : null;
        int limit = inn.getWicketLimit() != null ? inn.getWicketLimit()
                : ScoringEngine.wicketLimit(sides.get(inn.getBattingTeam().getId()).players().size());
        Score score = calculated != null ? calculated : engine.calculate(inn, events, inn.getMatch().getOversPerInnings(), limit);
        return new InningsView(inn.getId(), inn.getNumber(), sides.get(inn.getBattingTeam().getId()),
                sides.get(inn.getBowlingTeam().getId()), score.runs(), score.wickets(),
                ScoringEngine.overs(score.legalBalls()), score.legalBalls(), score.extras(),
                score.currentRunRate(), score.requiredRunRate(), score.runsNeeded(), score.ballsLeft(),
                score.partnershipRuns(), score.partnershipBalls(), score.battingCard(), score.bowlingCard(),
                score.fallOfWickets(), score.lastBalls(),
                inn.getCurrentStriker() == null ? null : inn.getCurrentStriker().getId(),
                inn.getCurrentStriker() == null ? null : inn.getCurrentStriker().getName(),
                inn.getCurrentNonStriker() == null ? null : inn.getCurrentNonStriker().getId(),
                inn.getCurrentNonStriker() == null ? null : inn.getCurrentNonStriker().getName(),
                inn.getCurrentBowler() == null ? null : inn.getCurrentBowler().getId(),
                inn.getCurrentBowler() == null ? null : inn.getCurrentBowler().getName(),
                score.completed(), inn.getTarget(), previousBowler, score.extrasByType(), score.overScores(), score.partnerships(), limit);
    }

    private BallView ballView(BallEvent event) {
        String label = ScoringEngine.label(event);
        return new BallView(event.getSequence(), event.getOverNumber(), event.getBallInOver(),
                event.getStriker().getName(), event.getNonStriker().getName(), event.getBowler().getName(),
                event.getRunsOffBat(), event.getExtraType(), event.getExtraRuns(), event.isWicket(),
                event.getDismissalType(), event.getPlayerOut() == null ? null : event.getPlayerOut().getName(),
                event.getCommentary(), event.getCreatedAt(), label,
                event.getStriker().getId(), event.getNonStriker().getId(), event.getBowler().getId());
    }

    private String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private void afterCommit(Runnable action) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            action.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() { action.run(); }
        });
    }
}
