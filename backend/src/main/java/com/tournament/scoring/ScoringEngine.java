package com.tournament.scoring;

import com.tournament.dto.ApiDtos.BattingLine;
import com.tournament.dto.ApiDtos.BowlingLine;
import com.tournament.dto.ApiDtos.FallOfWicket;
import com.tournament.entity.*;
import java.util.*;

public class ScoringEngine {
    public static int wicketLimit(long squadSize) {
        return squadSize > 1 ? (int) Math.min(10, squadSize - 1) : 10;
    }

    public record MatchResult(Team winner, String result) {}

    public record OverScore(int number, int runs, int wickets, int legalBalls, int extras,
                            String bowler, int dots, int boundaries, int conceded) {}

    public record Partnership(String first, String second, int runs, int balls, boolean broken,
                              int firstRuns, int secondRuns, int firstBalls, int secondBalls) {
        static Partnership from(BallEvent opening, int runs, int balls, boolean broken,
                                int firstRuns, int secondRuns, int firstBalls) {
            return new Partnership(opening.getStriker().getName(), opening.getNonStriker().getName(),
                    runs, balls, broken, firstRuns, secondRuns, firstBalls, balls - firstBalls);
        }
    }

    public record Score(int runs, int wickets, int extras, int legalBalls, boolean completed,
                        double currentRunRate, Double requiredRunRate, Integer runsNeeded,
                        Integer ballsLeft, int partnershipRuns, int partnershipBalls,
                        List<BattingLine> battingCard, List<BowlingLine> bowlingCard,
                        List<FallOfWicket> fallOfWickets, List<String> lastBalls, Map<ExtraType, Integer> extrasByType, List<OverScore> overScores,
                        List<Partnership> partnerships) {}

    private static final class Batter {
        final Player player;
        int runs, balls, fours, sixes, dotsFaced, singles, twos, threes;
        String howOut = "not out";
        Batter(Player player) { this.player = player; }
    }

    private static final class Bowler {
        final Player player;
        int legalBalls, maidens, conceded, wickets, dotBalls, wides, noBalls, boundaryRuns, wideRuns, noBallExtras;
        final Map<Integer, int[]> overs = new HashMap<>();
        Bowler(Player player) { this.player = player; }
    }

    public MatchResult calculateMatchResult(Team firstBattingTeam, int firstInningsRuns,
                                             Team chasingTeam, int chaseRuns, int wicketsLeft) {
        if (chaseRuns > firstInningsRuns) {
            return new MatchResult(chasingTeam, chasingTeam.getName() + " won by " + wicketsLeft + (wicketsLeft == 1 ? " wicket" : " wickets"));
        }
        if (chaseRuns == firstInningsRuns) return new MatchResult(null, "Match tied");
        int margin = firstInningsRuns - chaseRuns;
        return new MatchResult(firstBattingTeam,
                firstBattingTeam.getName() + " won by " + margin + (margin == 1 ? " run" : " runs"));
    }

    public Score calculate(Innings innings, List<BallEvent> events, int oversLimit, int wicketsLimit) {
        int runs = 0, wickets = 0, extras = 0, legalBalls = 0;
        List<OverScore> overScores = new ArrayList<>();
        Map<ExtraType, Integer> extrasByType = new EnumMap<>(ExtraType.class);
        List<Partnership> partnerships = new ArrayList<>();
        BallEvent opening = null;
        int partnershipRuns = 0, partnershipBalls = 0, firstRuns = 0, secondRuns = 0, firstBalls = 0;
        Map<Long, Batter> batters = new LinkedHashMap<>();
        Map<Long, Bowler> bowlers = new LinkedHashMap<>();
        List<FallOfWicket> fallOfWickets = new ArrayList<>();
        Deque<String> lastBalls = new ArrayDeque<>();

        for (BallEvent event : events) {
            int total = event.getRunsOffBat() + event.getExtraRuns();
            runs += total;
            extras += event.getExtraRuns();
            if (event.getExtraRuns() > 0) extrasByType.merge(event.getExtraType(), event.getExtraRuns(), Integer::sum);
            boolean legal = event.getExtraType() != ExtraType.WIDE && event.getExtraType() != ExtraType.NO_BALL;
            if (legal) legalBalls++;
            boolean chargedToBowler = event.getExtraType() == ExtraType.NONE
                    || event.getExtraType() == ExtraType.WIDE
                    || event.getExtraType() == ExtraType.NO_BALL;
            int number = event.getOverNumber();
            if (overScores.isEmpty() || overScores.getLast().number() != number)
                overScores.add(new OverScore(number, 0, 0, 0, 0, event.getBowler().getName(), 0, 0, 0));
            OverScore current = overScores.getLast();
            overScores.set(overScores.size() - 1, new OverScore(number, current.runs() + total,
                    current.wickets() + (event.isWicket() ? 1 : 0), current.legalBalls() + (legal ? 1 : 0),
                    current.extras() + event.getExtraRuns(), current.bowler(),
                    current.dots() + (legal && total == 0 ? 1 : 0),
                    current.boundaries() + (event.getRunsOffBat() == 4 || event.getRunsOffBat() == 6 ? 1 : 0),
                    current.conceded() + (chargedToBowler ? total : 0)));

            Batter striker = batters.computeIfAbsent(event.getStriker().getId(), id -> new Batter(event.getStriker()));
            Player partner = event.getNonStriker();
            batters.computeIfAbsent(partner.getId(), id -> new Batter(partner));
            if (legal) striker.balls++;
            if (legal && total == 0) striker.dotsFaced++;
            striker.runs += event.getRunsOffBat();
            if (event.getRunsOffBat() == 1) striker.singles++;
            if (event.getRunsOffBat() == 2) striker.twos++;
            if (event.getRunsOffBat() == 3) striker.threes++;
            if (event.getRunsOffBat() == 4) striker.fours++;
            if (event.getRunsOffBat() == 6) striker.sixes++;

            Bowler bowler = bowlers.computeIfAbsent(event.getBowler().getId(), id -> new Bowler(event.getBowler()));
            if (event.getRunsOffBat() == 4 || event.getRunsOffBat() == 6)
                bowler.boundaryRuns += event.getRunsOffBat();
            if (legal && total == 0) bowler.dotBalls++;
            if (event.getExtraType() == ExtraType.WIDE) {
                bowler.wides++;
                bowler.wideRuns += event.getExtraRuns();
            }
            if (event.getExtraType() == ExtraType.NO_BALL) {
                bowler.noBalls++;
                bowler.noBallExtras += event.getExtraRuns();
            }
            int[] over = bowler.overs.computeIfAbsent(event.getOverNumber(), ignored -> new int[2]);
            if (chargedToBowler) {
                bowler.conceded += total;
                over[1] += total;
            }
            if (legal) {
                bowler.legalBalls++;
                over[0]++;
                if (over[0] == 6 && over[1] == 0) bowler.maidens++;
            }
            if (event.isWicket()) {
                wickets++;
                if (event.getPlayerOut() != null) {
                    Batter out = batters.computeIfAbsent(event.getPlayerOut().getId(), id -> new Batter(event.getPlayerOut()));
                    out.howOut = dismissalText(event);
                }
                if (event.getDismissalType() != DismissalType.RUN_OUT) bowler.wickets++;
            }

            if (opening == null) opening = event;
            if (opening.getStriker().getId().equals(event.getStriker().getId())) {
                firstRuns += event.getRunsOffBat();
                if (legal) firstBalls++;
            } else {
                secondRuns += event.getRunsOffBat();
            }
            partnershipRuns += total;
            if (legal) partnershipBalls++;
            String label = label(event);
            lastBalls.addLast(label);
            while (lastBalls.size() > 12) lastBalls.removeFirst();

            if (event.isWicket()) {
                String batterName = event.getPlayerOut() == null ? "Wicket" : event.getPlayerOut().getName();
                fallOfWickets.add(new FallOfWicket(wickets, runs, overs(legalBalls), batterName, event.getOverNumber(), event.getSequence()));
                partnerships.add(Partnership.from(opening, partnershipRuns, partnershipBalls, true, firstRuns, secondRuns, firstBalls));
                opening = null;
                firstRuns = secondRuns = firstBalls = 0;
                partnershipRuns = 0;
                partnershipBalls = 0;
            }
        }

        if (opening != null) {
            partnerships.add(Partnership.from(opening, partnershipRuns, partnershipBalls, false, firstRuns, secondRuns, firstBalls));
        }

        boolean allOut = wickets >= wicketsLimit;
        int ballsLimit = oversLimit * 6;
        boolean oversFinished = legalBalls >= ballsLimit;
        boolean targetReached = innings.getNumber() == 2 && innings.getTarget() != null && runs >= innings.getTarget();
        boolean completed = allOut || oversFinished || targetReached;
        double crr = rate(runs, legalBalls);
        Integer runsNeeded = null, ballsLeft = null;
        Double rrr = null;
        if (innings.getNumber() == 2 && innings.getTarget() != null && !completed) {
            runsNeeded = Math.max(0, innings.getTarget() - runs);
            ballsLeft = Math.max(0, ballsLimit - legalBalls);
            rrr = ballsLeft == 0 ? 0.0 : round(runsNeeded * 6.0 / ballsLeft);
        }

        for (Player opener : Arrays.asList(innings.getCurrentStriker(), innings.getCurrentNonStriker())) {
            if (opener != null) batters.computeIfAbsent(opener.getId(), id -> new Batter(opener));
        }

        List<BattingLine> battingCard = batters.values().stream()
                .map(b -> new BattingLine(b.player.getId(), b.player.getName(), b.runs, b.balls,
                        b.fours, b.sixes, b.balls == 0 ? 0 : round(b.runs * 100.0 / b.balls),
                        b.howOut, !completed && innings.getCurrentStriker() != null && innings.getCurrentStriker().getId().equals(b.player.getId()), b.dotsFaced,
                        b.singles, b.twos, b.threes))
                .toList();

        List<BowlingLine> bowlingCard = bowlers.values().stream()
                .map(b -> new BowlingLine(b.player.getId(), b.player.getName(), overs(b.legalBalls),
                        b.maidens, b.conceded, b.wickets,
                        b.legalBalls == 0 ? 0 : round(b.conceded * 6.0 / b.legalBalls), b.legalBalls,
                        b.dotBalls, b.wides, b.noBalls, b.boundaryRuns, b.wideRuns, b.noBallExtras))
                .toList();

        return new Score(runs, wickets, extras, legalBalls, completed, crr, rrr, runsNeeded, ballsLeft,
                partnershipRuns, partnershipBalls, battingCard, bowlingCard, fallOfWickets, List.copyOf(lastBalls), Map.copyOf(extrasByType), List.copyOf(overScores),
                List.copyOf(partnerships));
    }

    public static boolean isLegal(ExtraType type) {
        return type != ExtraType.WIDE && type != ExtraType.NO_BALL;
    }

    public static boolean shouldSwapStrike(int completedRuns, boolean overComplete) {
        return ((completedRuns & 1) == 1) ^ overComplete;
    }

    public static void validateBowlerForOver(Player previousBowler, Player nextBowler, boolean sameOver) {
        if (previousBowler == null) return;
        boolean sameBowler = Objects.equals(previousBowler.getId(), nextBowler.getId());
        if (sameOver && !sameBowler) {
            throw new IllegalArgumentException("The same bowler must finish the current over");
        }
        if (!sameOver && sameBowler) {
            throw new IllegalArgumentException("A bowler cannot bowl two overs in a row");
        }
    }

    public static String overs(int legalBalls) {
        return (legalBalls / 6) + "." + (legalBalls % 6);
    }

    private static double rate(int runs, int balls) {
        return balls == 0 ? 0 : round(runs * 6.0 / balls);
    }

    private static double round(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    public static String label(BallEvent event) {
        if (event.isWicket()) {
            int total = event.getRunsOffBat() + event.getExtraRuns();
            return total == 0 ? "W" : "W+" + total;
        }
        return switch (event.getExtraType()) {
            case WIDE -> event.getExtraRuns() > 1 ? "Wd+" + (event.getExtraRuns() - 1) : "Wd";
            case NO_BALL -> {
                int additional = event.getRunsOffBat() + event.getExtraRuns() - 1;
                yield additional > 0 ? "Nb+" + additional : "Nb";
            }
            case BYE -> "B" + event.getExtraRuns();
            case LEG_BYE -> "Lb" + event.getExtraRuns();
            case NONE -> Integer.toString(event.getRunsOffBat());
        };
    }

    private static String dismissalText(BallEvent event) {
        if (event.getDismissalType() == null) return "out";
        return switch (event.getDismissalType()) {
            case BOWLED -> "b " + event.getBowler().getName();
            case CAUGHT -> "c · b " + event.getBowler().getName();
            case LBW -> "lbw b " + event.getBowler().getName();
            case STUMPED -> "st · b " + event.getBowler().getName();
            case HIT_WICKET -> "hit wicket b " + event.getBowler().getName();
            case RUN_OUT -> "run out";
        };
    }
}
