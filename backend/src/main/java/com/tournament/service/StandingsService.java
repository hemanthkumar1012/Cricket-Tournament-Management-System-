package com.tournament.service;

import com.tournament.dto.ApiDtos.StandingsRow;
import com.tournament.entity.*;
import com.tournament.repository.*;
import com.tournament.scoring.ScoringEngine;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

@Service
public class StandingsService {
    private static final class Totals {
        int played, won, lost, tiedNoResult, points, wins;
        long runsScored, ballsFaced, runsConceded, ballsBowled;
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

        for (Match match : matches.findAll()) {
            if (match.getCupName() != null) continue;
            if (match.getStatus() != MatchStatus.COMPLETED && match.getStatus() != MatchStatus.ABANDONED) continue;
            Totals first = totals.get(match.getTeam1().getId());
            Totals second = totals.get(match.getTeam2().getId());
            if (first == null || second == null) continue;

            first.played++;
            second.played++;
            if (match.getStatus() == MatchStatus.ABANDONED || match.getWinner() == null) {
                first.tiedNoResult++;
                second.tiedNoResult++;
                first.points++;
                second.points++;
            } else if (match.getWinner().getId().equals(match.getTeam1().getId())) {
                first.won++; first.wins++; first.points += 2; second.lost++;
            } else {
                second.won++; second.wins++; second.points += 2; first.lost++;
            }

            if (match.getStatus() == MatchStatus.ABANDONED) continue;
            for (Innings inn : innings.findByMatch_IdOrderByNumberAsc(match.getId())) {
                long legalBalls = inn.getLegalBalls();
                int wicketsLimit = inn.getWicketLimit() != null ? inn.getWicketLimit()
                        : ScoringEngine.wicketLimit(players.countByTeam_Id(inn.getBattingTeam().getId()));
                if (inn.getWickets() >= wicketsLimit) legalBalls = (long) match.getOversPerInnings() * 6L;

                Totals batting = totals.get(inn.getBattingTeam().getId());
                Totals bowling = totals.get(inn.getBowlingTeam().getId());
                if (batting != null) {
                    batting.runsScored += inn.getRuns();
                    batting.ballsFaced += legalBalls;
                }
                if (bowling != null) {
                    bowling.runsConceded += inn.getRuns();
                    bowling.ballsBowled += legalBalls;
                }
            }
        }

        return allTeams.stream().map(team -> {
                    Totals t = totals.get(team.getId());
                    double scoredRate = t.ballsFaced == 0 ? 0 : t.runsScored * 6.0 / t.ballsFaced;
                    double concededRate = t.ballsBowled == 0 ? 0 : t.runsConceded * 6.0 / t.ballsBowled;
                    double nrr = Math.round((scoredRate - concededRate) * 1000.0) / 1000.0;
                    return new StandingsRow(team.getId(), team.getName(), t.played, t.won,
                            t.lost, t.tiedNoResult, t.points, nrr);
                })
                .sorted(Comparator.comparingInt(StandingsRow::points).reversed()
                        .thenComparing(StandingsRow::netRunRate, Comparator.reverseOrder())
                        .thenComparing(StandingsRow::won, Comparator.reverseOrder())
                        .thenComparing(StandingsRow::team, String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(StandingsRow::teamId))
                .toList();
    }
}
