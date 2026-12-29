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
        String url = environment.getProperty("spring.datasource.url", "").strip();
        if (url.startsWith("postgres://") || url.startsWith("postgresql://") || url.startsWith("mysql://")) {
            throw new IllegalStateException("Use a JDBC address for DATABASE_URL on Render. "
                    + "Set the database username and password separately.");
        }
        boolean postgres = environment.matchesProfiles("postgres");
        if ((postgres && url.startsWith("jdbc:mysql:")) || (!postgres && url.startsWith("jdbc:postgresql:"))) {
            throw new IllegalStateException("The JDBC address does not match the active database profile. "
                    + "Check SPRING_PROFILES_ACTIVE and DATABASE_URL before startup.");
        }
        if (url.isBlank() || url.matches("(?i)jdbc:(mysql|postgresql)://(localhost|127[.]0[.]0[.]1|\\[::1\\])([:/?].*)?")) {
            throw new IllegalStateException("Set DATABASE_URL to the external database JDBC URL on Render. "
                    + "Check DATABASE_USERNAME and DATABASE_PASSWORD before starting CricPulse.");
        }
    }
}
