package com.tournament.service;

import com.tournament.dto.ApiDtos.*;
import com.tournament.entity.*;
import com.tournament.repository.*;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CupServiceTest {
    private final MatchRepository matches = mock(MatchRepository.class);
    private final TeamRepository teams = mock(TeamRepository.class);
    private final PlayerRepository players = mock(PlayerRepository.class);
    private final CupService cups = new CupService(matches, teams, players);
    private final LocalDateTime start = LocalDateTime.of(2027, 1, 8, 9, 0);

    @Test
    void drawKeepsTheSelectedOrderAndSpacesFixtures() {
        for (long id = 1; id <= 4; id++) {
            Team team = new Team();
            team.setId(id);
            when(teams.findById(id)).thenReturn(Optional.of(team));
            when(players.countByTeam_Id(id)).thenReturn(11L);
        }
        cups.create(new CupRequest("SVU", List.of(4L, 2L, 1L, 3L), "Oval", start, 5, 90));
        var fixtures = ArgumentCaptor.forClass(Match.class);
        verify(matches, times(2)).save(fixtures.capture());
        assertEquals(4L, fixtures.getAllValues().getFirst().getTeam1().getId());
        assertEquals(start.plusMinutes(90), fixtures.getValue().getScheduledAt());
        assertEquals(3, fixtures.getValue().getCupSlot());
    }

    @Test
    void refusesACorrectedQualifierBeforeLockingTheDraw() {
        Match result = mock(Match.class);
        when(result.getId()).thenReturn(4L);
        when(result.getNextSequence()).thenReturn(8L);
        when(matches.findForUpdate(4L)).thenReturn(Optional.of(result));
        var stale = new AdvanceRequest(List.of(4L), "Park", start, List.of(7L));
        assertThrows(IllegalStateException.class, () -> cups.advance(stale));
        verify(matches, never()).save(any());
    }

    @Test
    void rejectsInvalidSourceListsBeforeAcquiringLocks() {
        for (List<Long> ids : List.of(List.<Long>of(), List.of(1L, 1L), List.of(1L, 2L, 3L))) {
            assertThrows(IllegalArgumentException.class, () ->
                    cups.advance(new AdvanceRequest(ids, "Oval", start)));
        }
        verifyNoInteractions(matches);
    }

    @Test
    void aGroundClashLeavesBothResultsUnlocked() {
        Match left = completed(7, 2);
        Match right = completed(5, 3);
        when(matches.countClashes(start.plusDays(1), List.of(7L, 5L), "Park")).thenReturn(1L);
        assertThrows(IllegalArgumentException.class, () ->
                cups.advance(new AdvanceRequest(List.of(5L, 7L), " Park ", start.plusDays(1))));
        assertNull(left.getAdvancedTo());
        assertNull(right.getAdvancedTo());
        verify(matches, never()).save(any());
    }

    private Match completed(long id, int slot) {
        Match m = new Match();
        m.assignCup("SVU", slot, 1);
        m.setStatus(MatchStatus.COMPLETED);
        m.setScheduledAt(start);
        Team winner = new Team();
        winner.setId(id);
        m.setWinner(winner);
        when(matches.findForUpdate(id)).thenReturn(Optional.of(m));
        return m;
    }

    @Test
    void finalUsesWinnersAndCannotBeCreatedTwice() {
        Match left = completed(7, 2);
        Match right = completed(5, 3);
        Match saved = mock(Match.class);
        when(saved.getId()).thenReturn(8L);
        when(matches.save(any(Match.class))).thenReturn(saved);
        var request = new AdvanceRequest(List.of(5L, 7L), "Oval", start.plusDays(1));
        cups.advance(request);
        var next = ArgumentCaptor.forClass(Match.class);
        verify(matches).save(next.capture());
        assertEquals(1, next.getValue().getCupSlot());
        assertSame(left.getWinner(), next.getValue().getTeam1());
        assertSame(right.getWinner(), next.getValue().getTeam2());
        assertEquals(8L, left.getAdvancedTo());
        assertThrows(IllegalStateException.class, () -> cups.advance(request));
    }

    @Test
    void disallowsASidePlayingItselfInTheFinal() {
        Match left = completed(1, 2);
        completed(2, 3).setWinner(left.getWinner());
        var request = new AdvanceRequest(List.of(1L, 2L), "Park", start.plusDays(1));
        assertThrows(IllegalArgumentException.class, () -> cups.advance(request));
        verify(matches, never()).save(any());
    }

    @Test
    void aTieCannotSupplyAFinalist() {
        completed(1, 2).setWinner(null);
        completed(2, 3);
        assertThrows(IllegalArgumentException.class, () ->
                cups.advance(new AdvanceRequest(List.of(1L, 2L), "Oval", start.plusDays(1))));
        verify(matches, never()).save(any(Match.class));
    }
}
