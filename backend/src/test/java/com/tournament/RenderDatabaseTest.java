package com.tournament;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.junit.jupiter.api.Assertions.*;

class RenderDatabaseTest {
    @Test
    void explainsTheJdbcFormatWithoutLoggingTheAddress() {
        var env = new MockEnvironment().withProperty("RENDER_SERVICE_ID", "test");
        for (String scheme : java.util.List.of("postgres", "postgresql", "mysql")) {
            env.setProperty("spring.datasource.url", scheme + "://db.example.org/demo");
            var error = assertThrows(IllegalStateException.class, () -> TournamentApplication.checkDatabase(env));
            assertTrue(error.getMessage().contains("JDBC"));
            assertFalse(error.getMessage().contains("example.org"));
        }
    }

    @Test
    void renderCannotUseTheLocalDevelopmentDatabase() {
        var env = new MockEnvironment().withProperty("spring.datasource.url", "jdbc:mysql://localhost:3306/cricket_db");
        assertDoesNotThrow(() -> TournamentApplication.checkDatabase(env));
        env.setProperty("RENDER_SERVICE_ID", "test");
        assertThrows(IllegalStateException.class, () -> TournamentApplication.checkDatabase(env));
        env.setProperty("spring.datasource.url", "jdbc:mysql://db.example.org/cricpulse");
        assertDoesNotThrow(() -> TournamentApplication.checkDatabase(env));
        env.setProperty("spring.datasource.url", "jdbc:postgresql://db.example.org/cricpulse");
        assertThrows(IllegalStateException.class, () -> TournamentApplication.checkDatabase(env));
        env.setActiveProfiles("postgres");
        assertDoesNotThrow(() -> TournamentApplication.checkDatabase(env));
    }
}
