package com.tournament;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class TournamentApplication {
    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(TournamentApplication.class);
        app.addInitializers(context -> checkDatabase(context.getEnvironment()));
        app.run(args);
    }

    static void checkDatabase(org.springframework.core.env.Environment environment) {
        if (!environment.containsProperty("RENDER_SERVICE_ID")) return;
        int maximum = environment.getProperty("spring.datasource.hikari.maximum-pool-size", Integer.class, 10);
        int idle = environment.getProperty("spring.datasource.hikari.minimum-idle", Integer.class, 1);
        if (maximum < 1 || idle < 0 || idle > maximum) {
            throw new IllegalStateException("Set a positive database pool size and keep idle connections between zero and the pool size.");
        }
        long wait = environment.getProperty("spring.datasource.hikari.connection-timeout", Long.class, 10000L);
        long validation = environment.getProperty("spring.datasource.hikari.validation-timeout", Long.class, 3000L);
        if (validation < 250 || validation >= wait) {
            throw new IllegalStateException("Set DB_VALIDATION_MS to at least 250 and below DB_POOL_WAIT_MS.");
        }
        String url;
        try {
            url = environment.getProperty("spring.datasource.url", "");
            if (!url.equals(url.strip()) || url.chars().anyMatch(Character::isWhitespace)) {
                throw new IllegalStateException("Remove spaces and line breaks from DATABASE_URL on Render.");
            }
        } catch (IllegalArgumentException missingProperty) {
            throw new IllegalStateException("Set DATABASE_URL before starting CricPulse on Render.");
        }
        if (url.startsWith("postgres://") || url.startsWith("postgresql://") || url.startsWith("mysql://")) {
            throw new IllegalStateException("Use a JDBC address for DATABASE_URL on Render. "
                    + "Set the database username and password separately.");
        }
        if (!url.isEmpty() && !url.startsWith("jdbc:mysql://") && !url.startsWith("jdbc:postgresql://")) {
            throw new IllegalStateException("Use a MySQL or PostgreSQL JDBC address with an external host on Render.");
        }
        if (url.matches("(?i)jdbc:(mysql|postgresql)://[^/?]*@.*")
                || url.matches("(?i).*[?&](user|password)=[^&]*.*")) {
            throw new IllegalStateException("Remove credentials from DATABASE_URL. Set DATABASE_USERNAME and DATABASE_PASSWORD separately.");
        }
        boolean postgres = environment.matchesProfiles("postgres");
        if ((postgres && url.startsWith("jdbc:mysql:")) || (!postgres && url.startsWith("jdbc:postgresql:"))) {
            throw new IllegalStateException("The JDBC address does not match the active database profile. "
                    + "Check SPRING_PROFILES_ACTIVE and DATABASE_URL before startup.");
        }
        if (url.isBlank() || url.matches("jdbc:(mysql|postgresql)://([:/?].*)?")
                || url.matches("(?i)jdbc:(mysql|postgresql)://(localhost[.]?|127([.][0-9]{1,3}){3}|0[.]0[.]0[.]0|\\[::1\\])([:/?].*)?")) {
            throw new IllegalStateException("Set DATABASE_URL to the external database JDBC URL on Render. "
                    + "Check DATABASE_USERNAME and DATABASE_PASSWORD before starting CricPulse.");
        }
    }
}
