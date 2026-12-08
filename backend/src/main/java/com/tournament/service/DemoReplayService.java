package com.tournament.service;

import com.tournament.dto.ApiDtos.*;
import com.tournament.entity.*;
import com.tournament.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class DemoReplayService {
    private static final Logger log = LoggerFactory.getLogger(DemoReplayService.class);
    private static final String DEMO_VENUE = "CricPulse Demo Replay";
    private final boolean enabled;
    private final MatchRepository matches;
    private final TeamRepository teams;
    private final PlayerRepository players;
    private final InningsRepository innings;
    private final BallEventRepository balls;
    private final MatchService matchService;

    public DemoReplayService(@Value("${app.demo-mode:false}") boolean enabled,
                             MatchRepository matches, TeamRepository teams, PlayerRepository players,
                             InningsRepository innings, BallEventRepository balls, MatchService matchService) {
        this.enabled = enabled;
        this.matches = matches;
        this.teams = teams;
        this.players = players;
        this.innings = innings;
        this.balls = balls;
        this.matchService = matchService;
    }

    @Scheduled(fixedDelay = 4000, initialDelay = 4000)
    @Transactional
    public void replayNextDelivery() {
        if (!enabled) return;
        try {
            Match demo = findActiveDemo();
            if (demo == null || demo.getStatus() == MatchStatus.COMPLETED) {
                demo = createDemoMatch();
            }
            if (demo.getStatus() == MatchStatus.SCHEDULED) {
                matchService.saveToss(demo.getId(), new TossRequest(demo.getTeam1().getId(), TossDecision.BAT));
                List<Player> batting = players.findByTeam_IdOrderByIdAsc(demo.getTeam1().getId());
                List<Player> bowling = players.findByTeam_IdOrderByIdAsc(demo.getTeam2().getId());
                matchService.start(demo.getId(), new StartMatchRequest(batting.get(0).getId(), batting.get(1).getId(), bowling.get(0).getId()));
                return;
            }
            if (demo.getStatus() == MatchStatus.INNINGS_BREAK) {
                Innings second = innings.findByMatch_IdAndNumber(demo.getId(), 2).orElseThrow();
                List<Player> batting = players.findByTeam_IdOrderByIdAsc(second.getBattingTeam().getId());
                List<Player> bowling = players.findByTeam_IdOrderByIdAsc(second.getBowlingTeam().getId());
                matchService.start(demo.getId(), new StartMatchRequest(batting.get(0).getId(), batting.get(1).getId(), bowling.get(0).getId()));
                return;
            }
            if (demo.getStatus() != MatchStatus.LIVE) return;

            Innings current = innings.findByMatch_IdAndNumber(demo.getId(), demo.getCurrentInnings()).orElseThrow();
            int deliveryIndex = balls.findByInnings_IdOrderBySequenceAsc(current.getId()).size();
            BallEvent storedDelivery = findStoredDelivery(current.getNumber(), deliveryIndex);
            if (storedDelivery != null) {
                matchService.recordBall(demo.getId(), new BallRequest(
                        storedDelivery.getStriker().getId(),
                        storedDelivery.getNonStriker().getId(),
                        storedDelivery.getBowler().getId(),
                        storedDelivery.getRunsOffBat(),
                        storedDelivery.getExtraType(),
                        storedDelivery.getExtraRuns(),
                        storedDelivery.isWicket(),
                        storedDelivery.getDismissalType(),
                        storedDelivery.getPlayerOut() == null ? null : storedDelivery.getPlayerOut().getId(),
                        storedDelivery.getCommentary()));
                return;
            }

            Player striker = current.getCurrentStriker();
            Player nonStriker = current.getCurrentNonStriker();
            if (striker == null || nonStriker == null) return;

            List<Player> bowlingSquad = players.findByTeam_IdOrderByIdAsc(current.getBowlingTeam().getId());
            Player bowler = current.getCurrentBowler();
            if (bowler == null) {
                int nextOver = current.getLegalBalls() / 6;
                bowler = bowlingSquad.get(nextOver % bowlingSquad.size());
                BallEvent previous = balls.findTopByInnings_IdOrderBySequenceDesc(current.getId()).orElse(null);
                if (previous != null && previous.getBowler().getId().equals(bowler.getId())) {
                    bowler = bowlingSquad.get((nextOver + 1) % bowlingSquad.size());
                }
            }

            int delivery = balls.findByInnings_IdOrderBySequenceAsc(current.getId()).size() + 1;
            BallRequest ball;
            if (delivery % 19 == 0) {
                ball = new BallRequest(striker.getId(), nonStriker.getId(), bowler.getId(), 0, ExtraType.WIDE, 1, false, null, null, "Wide down leg");
            } else if (delivery % 29 == 0) {
                ball = new BallRequest(striker.getId(), nonStriker.getId(), bowler.getId(), 0, ExtraType.NO_BALL, 1, false, null, null, "No-ball over the waist");
            } else if (delivery % 23 == 0) {
                ball = new BallRequest(striker.getId(), nonStriker.getId(), bowler.getId(), 0, ExtraType.BYE, 1, false, null, null, "Quick single from the keeper");
            } else {
                int[] runs = {0, 1, 4, 0, 2, 1, 6, 0, 1, 0, 4, 1};
                int scored = runs[(delivery - 1) % runs.length];
                ball = new BallRequest(striker.getId(), nonStriker.getId(), bowler.getId(), scored, ExtraType.NONE, 0, false, null, null,
                        scored == 4 ? "Timed beautifully through the covers" : scored == 6 ? "A clean strike over the rope" : null);
            }
            matchService.recordBall(demo.getId(), ball);
        } catch (Exception exception) {
            log.warn("CricPulse demo replay skipped this tick: {}", exception.getMessage());
        }
    }

    private Match findActiveDemo() {
        return matches.findAll().stream().filter(match -> DEMO_VENUE.equals(match.getVenue()))
                .filter(match -> match.getStatus() == MatchStatus.LIVE || match.getStatus() == MatchStatus.SCHEDULED
                        || match.getStatus() == MatchStatus.INNINGS_BREAK || match.getStatus() == MatchStatus.COMPLETED)
                .max((left, right) -> Long.compare(left.getId(), right.getId())).orElse(null);
    }

    private BallEvent findStoredDelivery(int inningsNumber, int deliveryIndex) {
        Match source = findReplaySource();
        if (source == null) return null;
        Innings sourceInnings = innings.findByMatch_IdAndNumber(source.getId(), inningsNumber).orElse(null);
        if (sourceInnings == null) return null;
        List<BallEvent> sourceDeliveries = balls.findByInnings_IdOrderBySequenceAsc(sourceInnings.getId());
        return deliveryIndex < sourceDeliveries.size() ? sourceDeliveries.get(deliveryIndex) : null;
    }

    private Match findReplaySource() {
        return matches.findAll().stream()
                .filter(match -> "CricPulse Demo Arena".equals(match.getVenue()))
                .filter(match -> match.getStatus() == MatchStatus.COMPLETED)
                .min((left, right) -> Long.compare(left.getId(), right.getId()))
                .orElse(null);
    }

    private Match createDemoMatch() {
        Match source = findReplaySource();
        List<Team> teamsList = source == null
                ? teams.findAll()
                : List.of(source.getTeam1(), source.getTeam2());
        if (teamsList.size() < 2) throw new IllegalStateException("Demo replay needs two registered teams");
        MatchRequest request = new MatchRequest(teamsList.get(0).getId(), teamsList.get(1).getId(),
                DEMO_VENUE, LocalDateTime.now(), 20);
        MatchView created = matchService.create(request);
        return matches.findById(created.id()).orElseThrow();
    }
}
