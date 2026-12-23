package com.tournament;

import com.tournament.controller.ReadinessController;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ReadinessControllerTest {
    @Test
    void returnsAnUncachedEmptyResponseWhenTheScoreStoreIsUnavailable() {
        var jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForList(anyString())).thenThrow(new DataAccessResourceFailureException("offline"));
        var result = new ReadinessController(jdbc).ready();
        assertEquals(503, result.getStatusCode().value());
        assertEquals("no-store", result.getHeaders().getCacheControl());
        assertNull(result.getBody());
    }
}
