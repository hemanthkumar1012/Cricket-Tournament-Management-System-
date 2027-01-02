package com.tournament;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.junit.jupiter.api.Assertions.*;

class RenderDatabaseTest {
    @Test
    void rejectsWhitespaceBeforePassingTheOriginalAddressToTheDriver() {
        var env = new MockEnvironment().withProperty("RENDER_SERVICE_ID", "test");
        for (String url : java.util.List.of(" jdbc:mysql://db.example.org/cup", "jdbc:mysql://db.example.org/cup\n",
                "jdbc:mysql://db.example.org/cup 1")) {
            env.setProperty("spring.datasource.url", url);
            var failure = assertThrows(IllegalStateException.class, () -> TournamentApplication.checkDatabase(env));
            assertFalse(failure.getMessage().contains("example.org"));
        }
    }

    @Test
    void keepsCredentialsOutOfRenderJdbcAddresses() {
        var env = new MockEnvironment().withProperty("RENDER_SERVICE_ID", "test");
        for (String address : java.util.List.of("user:sample@db/cup", "db/cup?user=sample", "db/cup?ssl=true&PASSWORD=sample")) {
            env.setProperty("spring.datasource.url", "jdbc:mysql://" + address);
            var failure = assertThrows(IllegalStateException.class, () -> TournamentApplication.checkDatabase(env));
            assertFalse(failure.getMessage().contains("sample"));
        }
    }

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
    void rejectsAnUnresolvedPostgresAddressBeforePoolInitialisation() {
        var env = new MockEnvironment().withProperty("RENDER_SERVICE_ID", "test");
        env.setActiveProfiles("postgres");
        env.setProperty("spring.datasource.url", "${CRICPULSE_MISSING_TEST_URL}");
        var failure = assertThrows(IllegalStateException.class, () -> TournamentApplication.checkDatabase(env));
        assertTrue(failure.getMessage().contains("DATABASE_URL"));
        env.setProperty("spring.datasource.url", "jdbc:postgresql:postgres");
        assertThrows(IllegalStateException.class, () -> TournamentApplication.checkDatabase(env));
    }

    @Test
    void requiresAnExternalHostOnRender() {
        var env = new MockEnvironment().withProperty("RENDER_SERVICE_ID", "test");
        for (String host : java.util.List.of("", ":3306", "localhost.", "127.0.0.2", "0.0.0.0")) {
            env.setProperty("spring.datasource.url", "jdbc:mysql://" + host + "/cricpulse");
            assertThrows(IllegalStateException.class, () -> TournamentApplication.checkDatabase(env));
        }
    }

    @Test
    void checksRenderPoolLimitsBeforeOpeningConnections() {
        var env = new MockEnvironment().withProperty("RENDER_SERVICE_ID", "test")
                .withProperty("spring.datasource.url", "jdbc:mysql://db.example.org/cricpulse");
        for (int[] limits : new int[][]{{0, 0}, {3, -1}, {3, 4}, {4, 0}, {4, 4}}) {
            env.setProperty("spring.datasource.hikari.maximum-pool-size", String.valueOf(limits[0]));
            env.setProperty("spring.datasource.hikari.minimum-idle", String.valueOf(limits[1]));
            if (limits[0] == 4) assertDoesNotThrow(() -> TournamentApplication.checkDatabase(env));
            else assertThrows(IllegalStateException.class, () -> TournamentApplication.checkDatabase(env));
        }
    }

    @Test
    void leavesTimeToBorrowAConnectionAfterValidation() {
        var env = new MockEnvironment().withProperty("RENDER_SERVICE_ID", "test")
                .withProperty("spring.datasource.url", "jdbc:mysql://db.example.org/cricpulse")
                .withProperty("spring.datasource.hikari.connection-timeout", "5000");
        for (String timeout : java.util.List.of("200", "5000", "6000")) {
            env.setProperty("spring.datasource.hikari.validation-timeout", timeout);
            assertThrows(IllegalStateException.class, () -> TournamentApplication.checkDatabase(env));
        }
        env.setProperty("spring.datasource.hikari.validation-timeout", "2000");
        assertDoesNotThrow(() -> TournamentApplication.checkDatabase(env));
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
