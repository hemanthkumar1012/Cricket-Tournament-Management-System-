package com.tournament.service;

import com.tournament.entity.*;
import com.tournament.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class StandingsServiceTest {
    @Mock TeamRepository teams;
    @Mock MatchRepository matches;
    @Mock InningsRepository innings;
    @Mock PlayerRepository players;

    private StandingsService service;
    private Team firstTeam;
    private Team secondTeam;

    @BeforeEach
    void setUp() {
        service = new StandingsService(teams, matches, innings, players);
        firstTeam = team(1L, "First XI");
        secondTeam = team(2L, "Second XI");

        Match completed = new Match();
        completed.setTeam1(firstTeam);
        completed.setTeam2(secondTeam);
        completed.setStatus(MatchStatus.COMPLETED);
        completed.setWinner(firstTeam);
        completed.setTossWinner(firstTeam);

        Innings first = new Innings();
        first.setMatch(completed);
        first.setNumber(1);
        first.setBattingTeam(firstTeam);
        first.setBowlingTeam(secondTeam);
        first.setRuns(154);
        first.setExtras(7);
        first.setWickets(10);
        first.setLegalBalls(87);

        Innings second = new Innings();
        second.setMatch(completed);
        second.setNumber(2);
        second.setBattingTeam(secondTeam);
        second.setBowlingTeam(firstTeam);
        second.setRuns(142);
        second.setWickets(3);
        second.setLegalBalls(90);

        when(teams.findAll()).thenReturn(List.of(firstTeam, secondTeam));
        when(matches.leagueResults()).thenReturn(List.of(completed));
        when(innings.findByMatch_StatusAndMatch_CupNameIsNull(MatchStatus.COMPLETED)).thenReturn(List.of(first, second));
        when(players.countByTeam_Id(1L)).thenReturn(11L);
        when(players.countByTeam_Id(2L)).thenReturn(11L);
    }

    @Test
    void standingsCalculateAllOutNrrAndSortByPointsThenNrr() {
        var rows = service.calculate();

        assertEquals(2, rows.get(0).points());
        assertEquals("First XI", rows.get(0).team());
        assertEquals(-1.767, rows.get(0).netRunRate());
        assertEquals("W", rows.getFirst().form().getFirst().outcome());
        assertEquals("L", rows.getLast().form().getFirst().outcome());
        assertEquals("Second XI", rows.getFirst().form().getFirst().opponent());
        assertEquals(1L, rows.getLast().form().getFirst().opponentId());
        assertEquals(1, rows.getFirst().defended());
        assertEquals(1, rows.getLast().chased());
        assertEquals(0, rows.getLast().chaseWins());
        assertEquals(7, rows.getFirst().extrasReceived());
        assertEquals(7, rows.getLast().extrasGiven());
        assertEquals(10, rows.getLast().wicketsTaken());
        assertEquals(3, rows.getLast().wicketsLost());
        assertEquals(1, rows.getFirst().winsAfterToss());
        assertEquals(0, rows.getLast().tossWins());
        assertEquals(154, rows.getFirst().scored());
        assertEquals(120, rows.getFirst().faced());
        assertEquals(33, rows.getFirst().unusedBalls());
        assertEquals(33, rows.getLast().unusedBowlingBalls());
        assertEquals(0, rows.getLast().unusedBalls());
        assertEquals(142, rows.getFirst().conceded());
        assertEquals(90, rows.getFirst().bowled());
        assertEquals(0, rows.get(1).points());
        assertEquals("Second XI", rows.get(1).team());
        assertEquals(1.767, rows.get(1).netRunRate());
    }

    @Test
    void recalculatingTheSameCompletedMatchDoesNotDoubleCountIt() {
        var firstCalculation = service.calculate();
        var secondCalculation = service.calculate();

        assertEquals(firstCalculation, secondCalculation);
        assertEquals(1, firstCalculation.get(0).played());
        assertEquals(1, firstCalculation.get(0).won());
        verify(matches, times(2)).leagueResults();
    }

    @Test
    void reservePlayersDoNotReduceTheAllOutOverQuota() {
        when(players.countByTeam_Id(1L)).thenReturn(15L);
        assertEquals(-1.767, service.calculate().getFirst().netRunRate());
    }

    @Test
    void tiesAndWashoutsEarnTheSamePointsButRemainDistinct() {
        Match tie = new Match();
        Match washout = new Match();
        for (Match match : List.of(tie, washout)) {
            match.setTeam1(firstTeam);
            match.setTeam2(secondTeam);
        }
        tie.setStatus(MatchStatus.COMPLETED);
        washout.setStatus(MatchStatus.ABANDONED);
        when(matches.leagueResults()).thenReturn(List.of(tie, washout));
        for (var row : service.calculate()) {
            assertEquals(1, row.tied());
            assertEquals(1, row.noResult());
            assertEquals(2, row.tiedNoResult());
            assertEquals(2, row.points());
        }
    }

    private Team team(long id, String name) {
        Team team = new Team(name, name.substring(0, 2).toUpperCase(), "Captain");
        team.setId(id);
        return team;
    }
}
