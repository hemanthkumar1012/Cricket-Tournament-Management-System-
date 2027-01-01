package com.tournament.service;

import com.tournament.dto.ApiDtos.StandingsRow;
import com.tournament.dto.ApiDtos.LeagueResult;
import com.tournament.entity.*;
import com.tournament.repository.*;
import com.tournament.scoring.ScoringEngine;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

@Service
public class StandingsService {
    private static final class Totals {
        int played, won, lost, tiedNoResult, points, noResult;
        long extrasReceived, extrasGiven, wicketsLost, wicketsTaken;
        int tossWins, winsAfterToss;
        int battedFirst, defended, chased, chaseWins;
        final List<LeagueResult> form = new ArrayList<>(5);

        void recordResult(Match match, Team side) {
            if (match.getStatus() == MatchStatus.COMPLETED && match.getTossWinner() != null
                    && match.getTossWinner().getId().equals(side.getId())) {
                tossWins++;
                if (match.getWinner() != null && match.getWinner().getId().equals(side.getId())) winsAfterToss++;
            }
            if (form.size() == 5) return;
            String outcome = match.getStatus() == MatchStatus.ABANDONED ? "NR"
                    : match.getWinner() == null ? "T"
                    : match.getWinner().getId().equals(side.getId()) ? "W" : "L";
            Team opponent = side.getId().equals(match.getTeam1().getId()) ? match.getTeam2() : match.getTeam1();
            form.add(new LeagueResult(match.getId(), outcome, opponent.getId(), opponent.getName(), match.getResult()));
        }

        long unusedBowlingBalls, runsScored, ballsFaced, runsConceded, ballsBowled, unusedBalls;
    }

    private final TeamRepository teams;
    private final MatchRepository matches;
    private final InningsRepository innings;
    private final PlayerRepository players;

    public StandingsService(TeamRepository teams, MatchRepository matches,
                            InningsRepository innings, PlayerRepository players) {
        this.teams = teams;
        this.matches = matches;
        this.innings = innings;
        this.players = players;
    }

    @Transactional(readOnly = true)
    public List<StandingsRow> calculate() {
        List<Team> allTeams = teams.findAll();
        Map<Long, Totals> totals = new HashMap<>();
        allTeams.forEach(team -> totals.put(team.getId(), new Totals()));

        for (Match match : matches.leagueResults()) {
            Totals first = totals.get(match.getTeam1().getId());
            Totals second = totals.get(match.getTeam2().getId());
            if (first == null || second == null) continue;

            first.recordResult(match, match.getTeam1());
            second.recordResult(match, match.getTeam2());
            first.played++;
            second.played++;
            if (match.getStatus() == MatchStatus.ABANDONED || match.getWinner() == null) {
                if (match.getStatus() == MatchStatus.ABANDONED) {
                    first.noResult++;
                    second.noResult++;
                }
                first.tiedNoResult++;
                second.tiedNoResult++;
                first.points++;
                second.points++;
            } else if (match.getWinner().getId().equals(match.getTeam1().getId())) {
                first.won++; first.points += 2; second.lost++;
            } else {
                second.won++; second.points += 2; first.lost++;
            }
        }

        Map<Long, Integer> limits = new HashMap<>();
        for (Innings inn : innings.findByMatch_StatusAndMatch_CupNameIsNull(MatchStatus.COMPLETED)) {
            Match match = inn.getMatch();
            long legalBalls = inn.getLegalBalls();
            int wicketsLimit = inn.getWicketLimit() != null ? inn.getWicketLimit()
                    : limits.computeIfAbsent(inn.getBattingTeam().getId(),
                        id -> ScoringEngine.wicketLimit(players.countByTeam_Id(id)));
            if (inn.getWickets() >= wicketsLimit) legalBalls = (long) match.getOversPerInnings() * 6L;
            Totals batting = totals.get(inn.getBattingTeam().getId());
            Totals bowling = totals.get(inn.getBowlingTeam().getId());
            if (batting != null) {
                boolean won = match.getWinner() != null && match.getWinner().getId().equals(inn.getBattingTeam().getId());
                if (inn.getNumber() == 1) {
                    batting.battedFirst++;
                    if (won) batting.defended++;
                } else {
                    batting.chased++;
                    if (won) batting.chaseWins++;
                }
                batting.unusedBalls += legalBalls - inn.getLegalBalls();
                batting.extrasReceived += inn.getExtras();
                batting.wicketsLost += inn.getWickets();
                batting.runsScored += inn.getRuns();
                batting.ballsFaced += legalBalls;
            }
            if (bowling != null) {
                bowling.extrasGiven += inn.getExtras();
                bowling.wicketsTaken += inn.getWickets();
                bowling.runsConceded += inn.getRuns();
                bowling.unusedBowlingBalls += legalBalls - inn.getLegalBalls();
                bowling.ballsBowled += legalBalls;
            }
        }

        return allTeams.stream().map(team -> {
                    Totals t = totals.get(team.getId());
                    double scoredRate = t.ballsFaced == 0 ? 0 : t.runsScored * 6.0 / t.ballsFaced;
                    double concededRate = t.ballsBowled == 0 ? 0 : t.runsConceded * 6.0 / t.ballsBowled;
                    double nrr = Math.round((scoredRate - concededRate) * 1000.0) / 1000.0;
                    return new StandingsRow(team.getId(), team.getName(), t.played, t.won,
                            t.lost, t.tiedNoResult, t.points, nrr,
                            t.runsScored, t.ballsFaced, t.runsConceded, t.ballsBowled,
                            t.tiedNoResult - t.noResult, t.noResult, List.copyOf(t.form), team.getShortName(), t.unusedBalls,
                            t.battedFirst, t.defended, t.chased, t.chaseWins,
                            t.extrasReceived, t.extrasGiven, t.wicketsLost, t.wicketsTaken,
                            t.tossWins, t.winsAfterToss, t.unusedBowlingBalls);
                })
                .sorted(Comparator.comparingInt(StandingsRow::points).reversed()
                        .thenComparing(StandingsRow::netRunRate, Comparator.reverseOrder())
                        .thenComparing(StandingsRow::won, Comparator.reverseOrder())
                        .thenComparing(StandingsRow::team, String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(StandingsRow::teamId))
                .toList();
    }
}
