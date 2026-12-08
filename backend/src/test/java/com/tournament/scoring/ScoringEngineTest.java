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
    void wideAndNoBallAddExtrasAndNoLegalBall() {
        Innings innings = innings(1, null);
        List<BallEvent> events = List.of(
                ball(innings, 1, 0, ExtraType.WIDE, 1, false),
                ball(innings, 2, 4, ExtraType.NO_BALL, 1, false));

        ScoringEngine.Score score = engine.calculate(innings, events, 20, 10);

        assertEquals(6, score.runs());
        assertEquals(2, score.extras());
        assertEquals(0, score.legalBalls());
        assertEquals(0.0, score.currentRunRate());
        assertEquals(4, score.battingCard().get(0).runs());
        assertEquals(1, score.battingCard().get(0).balls());
        assertEquals(6, score.bowlingCard().get(0).runs());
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
        assertEquals(2, score.bowlingCard().get(0).legalBalls() == 2 ? 2 : 0);
        assertEquals(0, score.bowlingCard().get(0).runs());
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
    void oversUseBallRemaindersNotDecimalFractions() {
        assertEquals("14.3", ScoringEngine.overs(87));
        assertEquals("15.0", ScoringEngine.overs(90));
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
