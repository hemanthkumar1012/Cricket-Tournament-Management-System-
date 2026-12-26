package com.tournament;

import com.tournament.dto.ApiDtos.*;
import com.tournament.entity.PlayerRole;
import com.tournament.service.CupService;
import com.tournament.service.MatchService;
import com.tournament.service.TeamService;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("postgres")
@EnabledIfEnvironmentVariable(named = "CRICPULSE_TEST_PG_PORT", matches = "[0-9]{1,5}")
class PostgresCupTest {
    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        String schema = "cup_" + UUID.randomUUID().toString().replace("-", "");
        String jwt = UUID.randomUUID().toString() + UUID.randomUUID();
        String hash = new BCryptPasswordEncoder().encode(UUID.randomUUID().toString());
        registry.add("spring.datasource.url", () -> "jdbc:postgresql://127.0.0.1:"
                + System.getenv("CRICPULSE_TEST_PG_PORT") + "/postgres");
        registry.add("spring.datasource.username", () -> "tester");
        registry.add("spring.datasource.password", () -> System.getenv().getOrDefault("CRICPULSE_TEST_PG_PASSWORD", ""));
        registry.add("spring.flyway.default-schema", () -> schema);
        registry.add("spring.flyway.schemas", () -> schema);
        registry.add("spring.jpa.properties.hibernate.default_schema", () -> schema);
        registry.add("app.jwt.secret", () -> jwt);
        registry.add("app.admin.password-hash", () -> hash);
        registry.add("app.admin.username", () -> "tester");
    }

    @Autowired CupService cups;
    @Autowired MatchService matches;
    @Autowired TeamService teams;

    @Test
    void rollsBackTheOpeningRoundWhenTheSecondGroundIsBooked() {
        var sides = new ArrayList<Long>();
        for (int i = 1; i <= 4; i++) {
            Long id = teams.create(new TeamRequest("College " + i, "C" + i, "Asha")).id();
            teams.addPlayer(id, new PlayerRequest("Asha", PlayerRole.BATTER));
            teams.addPlayer(id, new PlayerRequest("Sai", PlayerRole.BOWLER));
            sides.add(id);
        }
        var start = LocalDateTime.of(2027, 1, 8, 9, 0);
        matches.create(new MatchRequest(sides.getFirst(), sides.get(1), "Oval", start.plusHours(1), 5));
        var draw = new CupRequest("College Cup", sides, "Oval", start, 5, 60);
        assertThrows(IllegalArgumentException.class, () -> cups.create(draw));
        assertEquals(1, matches.findAll().size());
        cups.create(new CupRequest("College Cup", sides, "Park", start, 5, 60));
        assertEquals(3, matches.findAll().size());
    }
}
