package com.tournament.scoring;

import com.tournament.entity.*;
import org.junit.jupiter.api.Test;
import java.util.ArrayList;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class ScoringEngineTest {
    private final ScoringEngine engine = new ScoringEngine();
    private final Team batting = new Team("Batting XI", "BAT", "Captain");
    private final Team bowling = new Team("Bowling XI", "BWL", "Captain");
    private final Player striker = player(1, "Opening batter", batting);
    private final Player nonStriker = player(2, "Partner", batting);
    private final Player bowler = player(3, "Opening bowler", bowling);

    @Test
    void countsIllegalDeliveriesSeparatelyFromPenaltyRuns() {
        Innings first = innings(1, null);
        var events = List.of(
                ball(first, 1, 0, ExtraType.WIDE, 3, false),
                ball(first, 2, 4, ExtraType.NO_BALL, 1, false),
                ball(first, 3, 0, ExtraType.BYE, 2, false),
                ball(first, 4, 0, ExtraType.NONE, 0, false));
        var score = engine.calculate(first, events, 5, 10);
        var figures = score.bowlingCard().getFirst();
        assertEquals(1, score.battingCard().getFirst().dotsFaced());
        assertEquals(1, figures.dotBalls());
        assertEquals(1, score.overScores().getFirst().dots());
        assertEquals(1, figures.wides());
        assertEquals(1, figures.noBalls());
        assertEquals(3, figures.wideRuns());
        assertEquals(1, figures.noBallExtras());
        assertEquals(8, figures.runs());
        assertEquals(4, figures.boundaryRuns());
        assertEquals(2, figures.legalBalls());
    }

    @Test
    void partnershipsIncludeRunOutRunsAndReopenOnUndo() {
        Innings innings = innings(1, null);
        var wide = ball(innings, 1, 0, ExtraType.WIDE, 1, false);
        var runOut = ball(innings, 2, 1, ExtraType.NONE, 0, true);
        runOut.setDismissalType(DismissalType.RUN_OUT);
        runOut.setPlayerOut(nonStriker);
        var next = ball(innings, 3, 0, ExtraType.NONE, 0, false);
        next.setStriker(player(4, "New batter", batting));
        next.setNonStriker(striker);

        var closed = new ScoringEngine.Partnership("Opening batter", "Partner", 2, 1, true, 1, 0, 1, 0);
        assertEquals(List.of(closed), engine.calculate(innings, List.of(wide, runOut), 20, 10).partnerships());
        var score = engine.calculate(innings, List.of(wide, runOut, next), 20, 10);
        assertEquals(List.of(closed, new ScoringEngine.Partnership("New batter", "Opening batter", 0, 1, false, 0, 0, 1, 0)),
                score.partnerships());
        assertEquals(List.of(new ScoringEngine.Partnership("Opening batter", "Partner", 1, 0, false, 0, 0, 0, 0)),
                engine.calculate(innings, List.of(wide), 20, 10).partnerships());
        assertTrue(engine.calculate(innings, List.of(), 20, 10).partnerships().isEmpty());
    }

    @Test
    void wideAndNoBallAddExtrasAndNoLegalBall() {
        Innings innings = innings(1, null);
        List<BallEvent> events = List.of(
                ball(innings, 1, 0, ExtraType.WIDE, 1, false),
                ball(innings, 2, 4, ExtraType.NO_BALL, 1, false));

        ScoringEngine.Score score = engine.calculate(innings, events, 20, 10);

        assertEquals(6, score.runs());
        assertEquals(List.of("Wd", "Nb+4"), score.lastBalls());
        assertEquals(new ScoringEngine.OverScore(1, 6, 0, 0, 2, "Opening bowler", 0, 1, 6), score.overScores().getFirst());
        assertEquals(java.util.Map.of(ExtraType.WIDE, 1, ExtraType.NO_BALL, 1), score.extrasByType());
        assertEquals(2, score.extras());
        assertEquals(0, score.legalBalls());
        assertEquals(0.0, score.currentRunRate());
        assertEquals(4, score.battingCard().get(0).runs());
        assertEquals(0, score.battingCard().get(0).balls());
        assertEquals(6, score.bowlingCard().get(0).runs());
        assertEquals(0, score.bowlingCard().get(0).legalBalls());
    }

    @Test
    void byesAndLegByesAreExtrasAndLegalBalls() {
        Innings innings = innings(1, null);
        List<BallEvent> events = List.of(
                ball(innings, 1, 0, ExtraType.BYE, 2, false),
                ball(innings, 2, 0, ExtraType.LEG_BYE, 1, false));

        ScoringEngine.Score score = engine.calculate(innings, events, 20, 10);

        assertEquals(3, score.runs());
        assertEquals(3, score.extras());
        assertEquals(2, score.legalBalls());
        assertEquals(0, score.battingCard().get(0).runs());
        assertEquals("0.2", score.bowlingCard().get(0).overs());
        assertEquals(2, score.bowlingCard().get(0).legalBalls());
        assertEquals(0, score.bowlingCard().get(0).runs());
    }

    @Test
    void countsOnlyRunsOffTheBatInTheScoringBreakdown() {
        var first = innings(1, null);
        var card = engine.calculate(first, List.of(
                ball(first, 1, 1, ExtraType.NO_BALL, 1, false),
                ball(first, 2, 2, ExtraType.NONE, 0, false),
                ball(first, 3, 0, ExtraType.BYE, 3, false)), 5, 10).battingCard().getFirst();
        assertEquals(1, card.singles());
        assertEquals(1, card.twos());
        assertEquals(0, card.threes());
    }

    @Test
    void battingAndBowlingFiguresAreDerivedFromDeliveries() {
        Innings innings = innings(1, null);
        List<BallEvent> events = List.of(
                ball(innings, 1, 4, ExtraType.NONE, 0, false),
                ball(innings, 2, 6, ExtraType.NONE, 0, false),
                ball(innings, 3, 0, ExtraType.NONE, 0, false));

        ScoringEngine.Score score = engine.calculate(innings, events, 20, 10);
        var batter = score.battingCard().get(0);
        var bowler = score.bowlingCard().get(0);

        assertEquals(10, batter.runs());
        assertEquals(3, batter.balls());
        assertEquals(1, batter.fours());
        assertEquals(1, batter.sixes());
        assertEquals(333.33, batter.strikeRate());
        assertEquals("0.3", bowler.overs());
        assertEquals(10, bowler.runs());
        assertEquals(0, bowler.wickets());
        assertEquals(20.0, bowler.economy());
    }

    @Test
    void inningsEndsAtSixLegalBalls() {
        Innings innings = innings(1, null);
        List<BallEvent> events = new ArrayList<>();
        for (int index = 1; index <= 6; index++) {
            events.add(ball(innings, index, 0, ExtraType.NONE, 0, false));
        }

        ScoringEngine.Score score = engine.calculate(innings, events, 1, 10);

        assertEquals(6, score.legalBalls());
        assertEquals("1.0", ScoringEngine.overs(score.legalBalls()));
        assertTrue(score.completed());
    }

    @Test
    void inningsEndsWhenTenWicketsFall() {
        Innings innings = innings(1, null);
        List<BallEvent> events = new ArrayList<>();
        for (int index = 1; index <= 10; index++) {
            BallEvent event = ball(innings, index, 0, ExtraType.NONE, 0, true);
            event.setDismissalType(DismissalType.BOWLED);
            event.setPlayerOut(striker);
            events.add(event);
        }

        ScoringEngine.Score score = engine.calculate(innings, events, 20, 10);

        assertEquals(10, score.wickets());
        assertTrue(score.completed());
        assertEquals(10, score.bowlingCard().get(0).wickets());
    }

    @Test
    void secondInningsEndsWhenTargetIsReached() {
        Innings innings = innings(2, 6);
        ScoringEngine.Score score = engine.calculate(
                innings, List.of(ball(innings, 1, 6, ExtraType.NONE, 0, false)), 20, 10);

        assertEquals(6, score.runs());
        assertTrue(score.completed());
        assertNull(score.runsNeeded());
    }

    @Test
    void aWicketOnTheOpeningWideBelongsToOverOne() {
        var first = innings(1, null);
        var wide = ball(first, 1, 0, ExtraType.WIDE, 1, true);
        wide.setDismissalType(DismissalType.STUMPED);
        var wicket = engine.calculate(first, List.of(wide), 2, 10).fallOfWickets().getFirst();
        assertEquals("0.0", wicket.overs());
        assertEquals(1, wicket.overNumber());
    }

    @Test
    void strikeRotationAccountsForRunsAndOverEnd() {
        assertTrue(ScoringEngine.shouldSwapStrike(1, false));
        assertTrue(ScoringEngine.shouldSwapStrike(3, false));
        assertTrue(ScoringEngine.shouldSwapStrike(5, false));
        assertFalse(ScoringEngine.shouldSwapStrike(2, false));
        assertTrue(ScoringEngine.shouldSwapStrike(0, true));
        assertFalse(ScoringEngine.shouldSwapStrike(1, true));
    }

    @Test
    void bowlerCannotFinishAnotherBowlersOverOrRepeatConsecutiveOvers() {
        assertDoesNotThrow(() -> ScoringEngine.validateBowlerForOver(bowler, bowler, true));
        assertThrows(IllegalArgumentException.class,
                () -> ScoringEngine.validateBowlerForOver(bowler, player(4, "Second bowler", bowling), true));
        assertThrows(IllegalArgumentException.class,
                () -> ScoringEngine.validateBowlerForOver(bowler, bowler, false));
        assertDoesNotThrow(() ->
                ScoringEngine.validateBowlerForOver(bowler, player(4, "Second bowler", bowling), false));
    }

    @Test
    void matchResultCalculatesRunsWicketsAndTie() {
        Team chasing = new Team("Chasing XI", "CH", "Captain");
        var byRuns = engine.calculateMatchResult(batting, 154, chasing, 142, 8);
        var byWickets = engine.calculateMatchResult(batting, 154, chasing, 155, 7);
        var tied = engine.calculateMatchResult(batting, 154, chasing, 154, 0);

        assertEquals(batting, byRuns.winner());
        assertEquals("Batting XI won by 12 runs", byRuns.result());
        assertEquals(chasing, byWickets.winner());
        assertEquals("Chasing XI won by 7 wickets", byWickets.result());
        assertEquals("Batting XI won by 1 run", engine.calculateMatchResult(batting, 5, chasing, 4, 3).result());
        assertEquals("Chasing XI won by 1 wicket", engine.calculateMatchResult(batting, 5, chasing, 6, 1).result());
        assertNull(tied.winner());
        assertEquals("Match tied", tied.result());
    }

    @Test
    void removingLastDeliveryRecalculatesFromRemainingStoredEvents() {
        Innings innings = innings(1, null);
        List<BallEvent> events = new ArrayList<>();
        events.add(ball(innings, 1, 4, ExtraType.NONE, 0, false));
        events.add(ball(innings, 2, 1, ExtraType.NONE, 0, false));

        ScoringEngine.Score beforeUndo = engine.calculate(innings, events, 20, 10);
        events.remove(events.size() - 1);
        ScoringEngine.Score afterUndo = engine.calculate(innings, events, 20, 10);

        assertEquals(5, beforeUndo.runs());
        assertEquals(4, afterUndo.runs());
        assertEquals(1, afterUndo.legalBalls());
        assertEquals("4", afterUndo.lastBalls().get(0));
    }

    @Test
    void oversUseBallRemaindersNotDecimalFractions() {
        assertEquals("14.3", ScoringEngine.overs(87));
        assertEquals("15.0", ScoringEngine.overs(90));
    }

    @Test
    void aWideOrNoBallSpoilsAMaidenButByesDoNot() {
        for (ExtraType type : List.of(ExtraType.WIDE, ExtraType.NO_BALL, ExtraType.BYE)) {
            Innings innings = innings(1, null);
            List<BallEvent> events = new ArrayList<>();
            events.add(ball(innings, 1, 0, type, 1, false));
            int deliveries = ScoringEngine.isLegal(type) ? 6 : 7;
            for (int i = 2; i <= deliveries; i++) {
                BallEvent dot = ball(innings, i, 0, ExtraType.NONE, 0, false);
                dot.setOverNumber(1);
                events.add(dot);
            }
            var score = engine.calculate(innings, events, 20, 10);
            var figures = score.bowlingCard().getFirst();
            assertEquals(figures.runs(), score.overScores().getFirst().conceded());
            assertEquals(type == ExtraType.BYE ? 1 : 0, figures.maidens(), type.name());
        }
    }

    @Test
    void bothOpenersAppearEvenBeforeTheFirstBall() {
        Innings first = innings(1, null);
        first.setCurrentStriker(striker);
        first.setCurrentNonStriker(nonStriker);
        var card = engine.calculate(first, List.of(), 1, 10).battingCard();
        assertEquals(2, card.size());
        assertTrue(card.getFirst().onStrike());
        assertEquals(0, card.getLast().balls());
        var finished = engine.calculate(first, List.of(ball(first, 1, 0, ExtraType.NONE, 0, true)), 1, 1);
        assertFalse(finished.battingCard().getFirst().onStrike());
    }

    private Innings innings(int number, Integer target) {
        Innings innings = new Innings();
        innings.setNumber(number);
        innings.setBattingTeam(batting);
        innings.setBowlingTeam(bowling);
        innings.setTarget(target);
        return innings;
    }

    private BallEvent ball(Innings innings, long sequence, int runs, ExtraType extraType,
                           int extraRuns, boolean wicket) {
        BallEvent event = new BallEvent();
        event.setInnings(innings);
        event.setMatchId(1L);
        event.setSequence(sequence);
        event.setOverNumber((int) ((sequence - 1) / 6) + 1);
        event.setBallInOver((int) ((sequence - 1) % 6) + 1);
        event.setStriker(striker);
        event.setNonStriker(nonStriker);
        event.setBowler(bowler);
        event.setRunsOffBat(runs);
        event.setExtraType(extraType);
        event.setExtraRuns(extraRuns);
        event.setWicket(wicket);
        if (wicket) {
            event.setDismissalType(DismissalType.BOWLED);
            event.setPlayerOut(striker);
        }
        return event;
    }

    private Player player(long id, String name, Team team) {
        Player player = new Player(name, PlayerRole.BATTER, team);
        player.setId(id);
        return player;
    }
}
