package com.tournament;

import com.tournament.controller.ReadinessController;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import com.tournament.repository.MatchRepository;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ReadinessControllerTest {
    @Test
    void handlesAnUnavailableConnectionBeforeTheReadTransactionStarts() {
        var matches = mock(MatchRepository.class);
        when(matches.existsById(0L)).thenThrow(
                new org.springframework.transaction.CannotCreateTransactionException("offline"));
        var result = new ReadinessController(matches).ready();
        assertEquals(503, result.getStatusCode().value());
        assertEquals("no-store", result.getHeaders().getCacheControl());
        assertNull(result.getBody());
    }

    @Test
    void returnsAnUncachedEmptyResponseWhenTheScoreStoreIsUnavailable() {
        var matches = mock(MatchRepository.class);
        when(matches.existsById(0L)).thenThrow(new DataAccessResourceFailureException("offline"));
        var result = new ReadinessController(matches).ready();
        assertEquals(503, result.getStatusCode().value());
        assertEquals("no-store", result.getHeaders().getCacheControl());
        assertNull(result.getBody());
    }
}
