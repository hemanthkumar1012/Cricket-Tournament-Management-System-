package com.tournament.config;

import com.tournament.entity.*;
import com.tournament.repository.*;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

@Component
@ConditionalOnProperty(name = "app.seed-data", havingValue = "true", matchIfMissing = true)
public class DemoDataInitializer implements ApplicationRunner {
    private final TeamRepository teams;
    private final PlayerRepository players;
    private final MatchRepository matches;
    private final InningsRepository innings;
    private final BallEventRepository balls;

    public DemoDataInitializer(TeamRepository teams, PlayerRepository players, MatchRepository matches,
                               InningsRepository innings, BallEventRepository balls) {
        this.teams = teams;
        this.players = players;
        this.matches = matches;
        this.innings = innings;
        this.balls = balls;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (teams.count() > 0) return;
        Team coastal = teams.save(new Team("Coastal Strikers", "CS", "Aarav Rao"));
        Team metro = teams.save(new Team("Metro Titans", "MT", "Kabir Shah"));
        Team valley = teams.save(new Team("Valley Royals", "VR", "Ishan Reddy"));
        Team harbor = teams.save(new Team("Harbor Kings", "HK", "Dev Malhotra"));

        for (Team team : List.of(coastal, metro, valley, harbor)) createRoster(team);
        createCompletedMatch(coastal, metro, 154, 142);
        createCompletedMatch(valley, harbor, 137, 146);
        createCompletedMatch(coastal, valley, 161, 159);

        Match scheduled = new Match();
        scheduled.setTeam1(metro);
        scheduled.setTeam2(harbor);
        scheduled.setOversPerInnings(20);
        scheduled.setVenue("Central Cricket Ground");
        scheduled.setStatus(MatchStatus.SCHEDULED);
        matches.save(scheduled);
    }

    private void createRoster(Team team) {
        String base = team.getShortName();
        PlayerRole[] roles = {
                PlayerRole.BATTER, PlayerRole.BATTER, PlayerRole.BATTER, PlayerRole.BATTER,
                PlayerRole.BATTER, PlayerRole.ALL_ROUNDER, PlayerRole.ALL_ROUNDER,
                PlayerRole.BOWLER, PlayerRole.BOWLER, PlayerRole.BOWLER, PlayerRole.WICKET_KEEPER
        };
        List<Player> roster = new ArrayList<>();
        for (int index = 0; index < 11; index++) {
            roster.add(new Player(base + " Player " + (index + 1), roles[index], team));
        }
        players.saveAll(roster);
    }

    private void createCompletedMatch(Team firstTeam, Team secondTeam, int firstScore, int secondScore) {
        Match match = new Match();
        match.setTeam1(firstTeam);
        match.setTeam2(secondTeam);
        match.setOversPerInnings(20);
        match.setVenue("CricPulse Demo Arena");
        match.setTossWinner(firstTeam);
        match.setTossDecision(TossDecision.BAT);
        match.setStatus(MatchStatus.COMPLETED);
        match.setCurrentInnings(2);
        match = matches.save(match);

        Innings first = new Innings();
        first.setMatch(match);
        first.setNumber(1);
        first.setBattingTeam(firstTeam);
        first.setBowlingTeam(secondTeam);
        first.setTarget(null);
        first = innings.save(first);
        long sequence = addDemoBalls(match, first, firstScore, 1);

        Innings second = new Innings();
        second.setMatch(match);
        second.setNumber(2);
        second.setBattingTeam(secondTeam);
        second.setBowlingTeam(firstTeam);
        second.setTarget(firstScore + 1);
        second = innings.save(second);
        sequence = addDemoBalls(match, second, secondScore, sequence);

        first.setRuns(firstScore);
        first.setWickets(2);
        first.setLegalBalls(120);
        first.setExtras(0);
        first.setCompleted(true);
        second.setRuns(secondScore);
        second.setWickets(2);
        second.setLegalBalls(120);
        second.setExtras(0);
        second.setCompleted(true);

        if (firstScore > secondScore) {
            match.setWinner(firstTeam);
            match.setResult(firstTeam.getName() + " won by " + (firstScore - secondScore) + " runs");
        } else if (secondScore > firstScore) {
            match.setWinner(secondTeam);
            match.setResult(secondTeam.getName() + " won by " + (11 - 1 - second.getWickets()) + " wickets");
        } else {
            match.setWinner(null);
            match.setResult("Match tied");
        }
        match.setNextSequence(sequence);
        matches.save(match);
    }

    private long addDemoBalls(Match match, Innings inn, int targetScore, long sequence) {
        List<Player> batters = players.findByTeam_IdOrderByIdAsc(inn.getBattingTeam().getId());
        List<Player> bowling = players.findByTeam_IdOrderByIdAsc(inn.getBowlingTeam().getId());
        List<Integer> pattern = new ArrayList<>();
        int[] base = {0, 1, 0, 4, 1, 0, 2, 1, 0, 6, 0, 1};
        for (int repeat = 0; repeat < 10; repeat++) for (int value : base) pattern.add(value);
        int delta = targetScore - pattern.stream().mapToInt(Integer::intValue).sum();
        for (int i = 0; delta < 0 && i < pattern.size(); i++) {
            int reduction = Math.min(pattern.get(i), -delta);
            pattern.set(i, pattern.get(i) - reduction);
            delta += reduction;
        }
        for (int i = 0; delta > 0 && i < pattern.size(); i++) {
            int increase = Math.min(6 - pattern.get(i), delta);
            pattern.set(i, pattern.get(i) + increase);
            delta -= increase;
        }

        int strikerIndex = 0;
        int nonStrikerIndex = 1;
        List<BallEvent> deliveries = new ArrayList<>();
        for (int ballIndex = 0; ballIndex < 120; ballIndex++) {
            int over = ballIndex / 6 + 1;
            int ballInOver = ballIndex % 6 + 1;
            int runs = pattern.get(ballIndex);
            boolean wicket = ballIndex == 24 || ballIndex == 60;
            BallEvent event = new BallEvent();
            event.setInnings(inn);
            event.setMatchId(match.getId());
            event.setSequence(sequence++);
            event.setOverNumber(over);
            event.setBallInOver(ballInOver);
            event.setStriker(batters.get(strikerIndex));
            event.setNonStriker(batters.get(nonStrikerIndex));
            event.setBowler(bowling.get((over - 1) % bowling.size()));
            event.setRunsOffBat(runs);
            event.setExtraType(ExtraType.NONE);
            event.setExtraRuns(0);
            event.setWicket(wicket);
            if (wicket) {
                event.setDismissalType(DismissalType.BOWLED);
                event.setPlayerOut(batters.get(strikerIndex));
                event.setCommentary("Clean bowled — the batter has to go");
            } else {
                event.setCommentary(runs == 4 ? "Driven through the gap for four" : runs == 6 ? "Launched over the boundary" : null);
            }
            deliveries.add(event);

            if (wicket) {
                strikerIndex = 2 + (ballIndex > 24 ? 1 : 0);
            } else if (runs % 2 != 0) {
                int swap = strikerIndex;
                strikerIndex = nonStrikerIndex;
                nonStrikerIndex = swap;
            }
            if (ballInOver == 6) {
                int swap = strikerIndex;
                strikerIndex = nonStrikerIndex;
                nonStrikerIndex = swap;
            }
        }
        balls.saveAll(deliveries);
        return sequence;
    }
}
