package com.tournament;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.junit.jupiter.api.Assertions.*;

class RenderDatabaseTest {
    @Test
    void renderCannotUseTheLocalDevelopmentDatabase() {
        var env = new MockEnvironment().withProperty("spring.datasource.url", "jdbc:mysql://localhost:3306/cricket_db");
        assertDoesNotThrow(() -> TournamentApplication.checkDatabase(env));
        env.setProperty("RENDER_SERVICE_ID", "test");
        assertThrows(IllegalStateException.class, () -> TournamentApplication.checkDatabase(env));
        env.setProperty("spring.datasource.url", "jdbc:postgresql://db.example.org/cricpulse");
        assertDoesNotThrow(() -> TournamentApplication.checkDatabase(env));
    }
}
