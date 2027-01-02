package com.tournament.security;

import com.fasterxml.jackson.databind.JsonNode;
import com.tournament.dto.ApiDtos.*;
import com.tournament.entity.*;
import com.tournament.service.MatchService;
import com.tournament.service.TeamService;
import org.springframework.transaction.annotation.Transactional;
import static org.junit.jupiter.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class SecurityIntegrationTest {
    private static final String PASSWORD = "test-password";
    private static final String PASSWORD_HASH = new BCryptPasswordEncoder().encode(PASSWORD);

    @Autowired MockMvc mockMvc;
    @Autowired MatchService matches;
    @Autowired TeamService teams;
    @Autowired com.tournament.repository.MatchRepository fixtures;

    @Test
    @Transactional
    void checksBothSidesAndTheGroundAtTheRequestedTime() {
        Long home = teams.create(new TeamRequest("Green XI", "GRN", "Nila")).id();
        Long away = teams.create(new TeamRequest("River XI", "RIV", "Bina")).id();
        var time = java.time.LocalDateTime.of(2027, 1, 8, 9, 0);
        Long id = matches.create(new MatchRequest(home, away, "Oval", time, 5)).id();
        var others = java.util.List.of(-1L, -2L);
        assertEquals(1, fixtures.countClashes(time, others, "OVAL"));
        assertEquals(1, fixtures.countClashes(time, java.util.List.of(-1L, away), "Park"));
        assertEquals(0, fixtures.countClashes(time.plusMinutes(90), others, "Oval"));
        var clash = new MatchRequest(away, home, "Park", time, 5);
        assertThrows(IllegalArgumentException.class, () -> matches.create(clash));
        matches.recordWashout(id, null);
        assertNotNull(matches.create(clash).id());
        assertEquals(0, fixtures.countClashes(time, others, "Oval"));
    }

    @Test
    @Transactional
    void scorerCanCheckTheLatestRevisionWithoutFetchingScorecards() throws Exception {
        Long a = teams.create(new TeamRequest("Harbour", "HA", "Manu")).id();
        Long b = teams.create(new TeamRequest("Hills", "HI", "Usha")).id();
        var game = matches.create(new MatchRequest(a, b, null, null, 10));
        var toss = matches.saveToss(game.id(), new TossRequest(a, TossDecision.BAT));
        mockMvc.perform(get("/api/matches/" + game.id() + "/revision"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.nextSequence").value(toss.nextSequence()))
                .andExpect(jsonPath("$.innings").doesNotExist());
    }

    @Test
    @Transactional
    void reschedulingKeepsTheMatchLinkAndStopsAtTheToss() {
        Long a = teams.create(new TeamRequest("Town", "TW", "Manu")).id();
        Long b = teams.create(new TeamRequest("City", "CT", "Usha")).id();
        var game = matches.create(new MatchRequest(a, b, null, null, 10));
        var slot = new ScheduleRequest("Oval", java.time.LocalDateTime.of(2027, 2, 3, 9, 0));
        var moved = matches.reschedule(game.id(), slot, game.nextSequence());
        assertEquals(game.id(), moved.id());
        assertEquals(slot.scheduledAt(), moved.scheduledAt());
        assertEquals(10, moved.oversPerInnings());
        var shorter = new ScheduleRequest(slot.venue(), slot.scheduledAt(), 6);
        assertEquals(6, matches.reschedule(game.id(), shorter, moved.nextSequence()).oversPerInnings());
        assertThrows(IllegalStateException.class, () -> matches.reschedule(game.id(), slot, game.nextSequence()));
        var toss = matches.saveToss(game.id(), new TossRequest(a, TossDecision.BAT));
        assertThrows(IllegalStateException.class, () -> matches.reschedule(game.id(), slot, toss.nextSequence()));
    }

    @Test
    @Transactional
    void chaseCanBeReopenedAfterAWinningWide() {
        Long home = teams.create(new TeamRequest("Lake XI", "LXI", "Ravi")).id();
        Long away = teams.create(new TeamRequest("Hill XI", "HXI", "Manu")).id();
        Long ravi = teams.addPlayer(home, new PlayerRequest("Ravi", PlayerRole.BATTER)).id();
        Long ajay = teams.addPlayer(home, new PlayerRequest("Ajay", PlayerRole.BOWLER)).id();
        Long manu = teams.addPlayer(away, new PlayerRequest("Manu", PlayerRole.BATTER)).id();
        Long uma = teams.addPlayer(away, new PlayerRequest("Uma", PlayerRole.BOWLER)).id();
        Long id = matches.create(new MatchRequest(home, away, "Oval", null, 2)).id();
        matches.saveToss(id, new TossRequest(home, TossDecision.BAT));
        matches.start(id, new StartMatchRequest(ravi, ajay, uma));
        var hit = matches.recordBall(id, new BallRequest(ravi, ajay, uma, 0, ExtraType.WIDE, 1,
                true, DismissalType.HIT_WICKET, ravi, null));
        var card = hit.innings().getFirst();
        assertEquals(1, card.runs());
        assertEquals(0, card.legalBalls());
        assertEquals(1, card.bowlingCard().getFirst().wickets());
        matches.undoLastBall(id, hit.nextSequence());
        matches.recordBall(id, new BallRequest(ravi, ajay, uma, 0, ExtraType.NONE, 0,
                true, DismissalType.BOWLED, ravi, null));
        var breakScore = matches.findById(id);
        var corrected = matches.undoLastBall(id, breakScore.nextSequence());
        assertEquals(1, corrected.innings().size());
        assertEquals(MatchStatus.LIVE, corrected.status());
        matches.recordBall(id, new BallRequest(ravi, ajay, uma, 0, ExtraType.NONE, 0,
                true, DismissalType.BOWLED, ravi, null));
        teams.addPlayer(home, new PlayerRequest("Vijay", PlayerRole.BATTER));
        var firstInnings = matches.findById(id).innings().getFirst();
        assertTrue(firstInnings.completed());
        assertEquals(1, firstInnings.wicketLimit());
        matches.start(id, new StartMatchRequest(manu, uma, ajay));
        MatchView result = matches.recordBall(id, new BallRequest(manu, uma, ajay, 0,
                ExtraType.WIDE, 1, false, null, null, null));
        assertEquals(away, result.winner().id());
        assertEquals(result, matches.findAll().stream().filter(game -> game.id().equals(id)).findFirst().orElseThrow());
        MatchView reopened = matches.undoLastBall(id, result.nextSequence());
        assertEquals(reopened, matches.findAll().stream().filter(game -> game.id().equals(id)).findFirst().orElseThrow());
        assertEquals(MatchStatus.LIVE, reopened.status());
        assertNull(reopened.winner());
        assertEquals(0, reopened.innings().get(1).runs());
    }

    @Test
    @Transactional
    void undoUnlocksTheBowlerOnlyWhenTheWholeOverHasBeenRemoved() {
        Long home = teams.create(new TeamRequest("City XI", "CXI", "Anu")).id();
        Long away = teams.create(new TeamRequest("River XI", "RXI", "Ram")).id();
        Long anu = teams.addPlayer(home, new PlayerRequest("Anu", PlayerRole.BATTER)).id();
        Long dev = teams.addPlayer(home, new PlayerRequest("Dev", PlayerRole.BATTER)).id();
        Long ram = teams.addPlayer(away, new PlayerRequest("Ram", PlayerRole.BOWLER)).id();
        Long raj = teams.addPlayer(away, new PlayerRequest("Raj", PlayerRole.BOWLER)).id();
        Long id = matches.create(new MatchRequest(home, away, "Park", null, 2)).id();
        matches.saveToss(id, new TossRequest(home, TossDecision.BAT));
        matches.start(id, new StartMatchRequest(anu, dev, ram));
        for (int i = 0; i < 6; i++) {
            matches.recordBall(id, new BallRequest(anu, dev, ram, 0, ExtraType.NONE, 0,
                    false, null, null, null));
        }
        matches.recordBall(id, new BallRequest(dev, anu, raj, 0, ExtraType.WIDE, 1,
                false, null, null, null));
        MatchView dot = matches.recordBall(id, new BallRequest(dev, anu, raj, 0, ExtraType.NONE, 0,
                false, null, null, null));
        assertEquals(6, matches.commentary(id, 1, 1).events().size());
        var second = matches.commentary(id, 1, 2).events();
        assertEquals(2, second.size());
        var earlier = matches.commentary(id, 1, null, second.getLast().sequence());
        assertEquals(6, earlier.events().size());
        assertFalse(earlier.hasMore());
        assertEquals(ram, earlier.events().getFirst().bowlerId());
        assertEquals(anu, earlier.events().getFirst().strikerId());
        assertEquals(ExtraType.WIDE, second.getLast().extraType());
        MatchView wide = matches.undoLastBall(id, dot.nextSequence());
        assertEquals(1, matches.commentary(id, 1, 2).events().size());
        assertEquals(raj, wide.innings().get(0).bowlerId());
        InningsView over = matches.undoLastBall(id, wide.nextSequence()).innings().get(0);
        assertNull(over.bowlerId());
        assertEquals(ram, over.previousBowler());
    }

    @Test
    @Transactional
    void undoAllowsTheIncomingBatterToBeCorrectedAfterANonStrikerRunOut() {
        Long home = teams.create(new TeamRequest("Town XI", "TXI", "Anu")).id();
        Long away = teams.create(new TeamRequest("Fort XI", "FXI", "Ram")).id();
        Long anu = teams.addPlayer(home, new PlayerRequest("Anu", PlayerRole.BATTER)).id();
        Long dev = teams.addPlayer(home, new PlayerRequest("Dev", PlayerRole.BATTER)).id();
        Long maya = teams.addPlayer(home, new PlayerRequest("Maya", PlayerRole.BATTER)).id();
        Long raj = teams.addPlayer(away, new PlayerRequest("Raj", PlayerRole.BOWLER)).id();
        teams.addPlayer(away, new PlayerRequest("Ram", PlayerRole.BATTER));
        Long id = matches.create(new MatchRequest(home, away, "Park", null, 2)).id();
        matches.saveToss(id, new TossRequest(home, TossDecision.BAT));
        matches.start(id, new StartMatchRequest(anu, dev, raj));
        matches.recordBall(id, new BallRequest(anu, dev, raj, 0, ExtraType.NONE, 0,
                true, DismissalType.RUN_OUT, dev, null));
        MatchView next = matches.recordBall(id, new BallRequest(anu, maya, raj, 1, ExtraType.NONE, 0,
                false, null, null, null));
        var corrected = matches.undoLastBall(id, next.nextSequence()).innings().getFirst();
        assertEquals(anu, corrected.strikerId());
        assertNull(corrected.nonStrikerId());
        assertEquals(1, corrected.wickets());
    }

    @Autowired ObjectMapper objectMapper;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> "jdbc:h2:mem:cricpulse-test;MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE");
        registry.add("spring.datasource.driver-class-name", () -> "org.h2.Driver");
        registry.add("spring.datasource.username", () -> "sa");
        registry.add("spring.datasource.password", () -> "");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "create-drop");
        registry.add("spring.flyway.enabled", () -> "false");
        registry.add("app.jwt.secret", () -> "cricpulse-test-secret-key-with-at-least-thirty-two-bytes-2026");
        registry.add("app.admin.username", () -> "admin");
        registry.add("app.admin.password-hash", () -> PASSWORD_HASH);
        registry.add("app.demo-mode", () -> "false");
        registry.add("app.cors.origins", () -> "http://localhost:5173");
    }

    @Test
    void publicReadsAreAvailableWithoutAuthentication() throws Exception {
        mockMvc.perform(get("/api/ready")).andExpect(status().isNoContent())
                .andExpect(header().string("Cache-Control", "no-store"));
        mockMvc.perform(get("/api/teams")).andExpect(status().isOk());
    }

    @Test
    void allMutationRoutesRequireAnAdminToken() throws Exception {
        mockMvc.perform(post("/api/teams")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Unauthorised XI\",\"shortName\":\"UAX\",\"captain\":\"Captain\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void loginReturnsTokenThatAuthorisesWrites() throws Exception {
        String response = mockMvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(new LoginPayload("admin", PASSWORD))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        JsonNode json = objectMapper.readTree(response);
        String token = json.get("token").asText();
        org.junit.jupiter.api.Assertions.assertFalse(token.isBlank());

        mockMvc.perform(post("/api/teams")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Integration XI\",\"shortName\":\"ITX\",\"captain\":\"Captain\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Integration XI"));
    }

    private JsonNode create(String path, Object body) throws Exception {
        var result = mockMvc.perform(post(path).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsBytes(body)))
                .andExpect(status().isOk()).andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsByteArray());
    }

    @Test
    @Transactional
    @org.springframework.security.test.context.support.WithMockUser(roles = "ADMIN")
    void invalidSquadEntryLeavesTheWholeTeamUnchanged() throws Exception {
        Long id = teams.create(new TeamRequest("Park XI", "PX", "Ram")).id();
        String path = "/api/teams/" + id + "/players/batch";
        var batter = new PlayerRequest("Ram", PlayerRole.BATTER);
        var invalid = new SquadRequest(java.util.List.of(batter, new PlayerRequest(" ", PlayerRole.BOWLER)));
        mockMvc.perform(post(path).contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsBytes(invalid))).andExpect(status().isBadRequest());
        assertTrue(teams.findById(id).players().isEmpty());
        var saved = create(path, new SquadRequest(java.util.List.of(batter, new PlayerRequest("Uma", PlayerRole.BOWLER))));
        assertEquals(2, saved.get("players").size());
    }

    @Test
    @Transactional
    void aWashoutCannotBeCountedTwiceOrStartedLater() {
        Long a = teams.create(new TeamRequest("North", "N", "Ram")).id();
        Long b = teams.create(new TeamRequest("South", "S", "Uma")).id();
        MatchView game = matches.create(new MatchRequest(a, b, null, null, 10));
        MatchView result = matches.recordWashout(game.id(), game.nextSequence());
        assertNull(result.winner());
        assertEquals(MatchStatus.ABANDONED, result.status());
        assertThrows(IllegalStateException.class, () -> matches.recordWashout(game.id(), result.nextSequence()));
        assertThrows(IllegalStateException.class, () -> matches.saveToss(game.id(), new TossRequest(a, TossDecision.BAT)));
    }

    private long register(long team, String name) throws Exception {
        return create("/api/teams/" + team + "/players", java.util.Map.of(
                "name", name, "role", "ALL_ROUNDER")).get("id").asLong();
    }

    @Test
    @org.springframework.security.test.context.support.WithMockUser(roles = "ADMIN")
    void oldScorerCannotRepeatOrUndoAnotherScorersDelivery() throws Exception {
        long a = create("/api/teams", java.util.Map.of("name", "College A", "captain", "Gita")).get("id").asLong();
        long b = create("/api/teams", java.util.Map.of("name", "College B", "captain", "Uma")).get("id").asLong();
        long opener = register(a, "Gita");
        long partner = register(a, "Priya");
        long bowler = register(b, "Uma");
        long reserve = register(b, "Nisha");
        long match = create("/api/matches", java.util.Map.of(
                "team1Id", a, "team2Id", b, "oversPerInnings", 2)).get("id").asLong();
        String path = "/api/matches/" + match;
        var toss = java.util.Map.of("winnerTeamId", a, "decision", "BAT");
        var selection = java.util.Map.of("strikerId", opener, "nonStrikerId", partner, "bowlerId", bowler);
        create(path + "/toss?expected=1", toss);
        mockMvc.perform(post(path + "/toss?expected=1").contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsBytes(toss))).andExpect(status().isConflict());
        mockMvc.perform(post(path + "/start?expected=1").contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsBytes(selection))).andExpect(status().isConflict());
        create(path + "/start?expected=2", selection);
        var ball = new java.util.HashMap<String, Object>();
        ball.put("strikerId", opener);
        ball.put("nonStrikerId", partner);
        ball.put("bowlerId", reserve);
        ball.put("extraType", "NONE");
        ball.put("runsOffBat", 2);
        String first = path + "/balls?expected=3";
        mockMvc.perform(post(first).contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsBytes(ball))).andExpect(status().isBadRequest());
        ball.put("bowlerId", bowler);
        create(first, ball);
        mockMvc.perform(get(path))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.innings[0].partnerships[0].firstBalls").value(1))
                .andExpect(jsonPath("$.innings[0].partnerships[0].secondBalls").value(0))
                .andExpect(jsonPath("$.innings[0].overScores[0].conceded").value(2));
        mockMvc.perform(post(first).contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsBytes(ball))).andExpect(status().isConflict());
        mockMvc.perform(delete(path + "/balls/last?expected=3")).andExpect(status().isConflict());
        mockMvc.perform(get(path + "/commentary?before=1")).andExpect(status().isBadRequest());
        mockMvc.perform(get(path + "/commentary?innings=1&over=1&before=3")).andExpect(status().isBadRequest());
        mockMvc.perform(get(path + "/commentary?over=1")).andExpect(status().isBadRequest());
        mockMvc.perform(get(path + "/commentary?innings=1&over=51")).andExpect(status().isBadRequest());
        mockMvc.perform(get(path + "/commentary?innings=1&over=1"))
                .andExpect(jsonPath("$.events.length()").value(1));
        mockMvc.perform(get(path + "/commentary?innings=1&before=3"))
                .andExpect(jsonPath("$.events").isEmpty());
        mockMvc.perform(get(path + "/commentary?innings=1&before=4"))
                .andExpect(jsonPath("$.events[0].sequence").value(3))
                .andExpect(jsonPath("$.hasMore").value(false));
        mockMvc.perform(get(path + "/commentary?innings=3")).andExpect(status().isBadRequest());
        mockMvc.perform(get(path + "/commentary?innings=1")).andExpect(jsonPath("$.events.length()").value(1));
        mockMvc.perform(get(path + "/commentary?innings=2")).andExpect(jsonPath("$.events.length()").value(0));
        mockMvc.perform(delete(path + "/balls/last?expected=4")).andExpect(status().isOk())
                .andExpect(jsonPath("$.innings[0].runs").value(0)).andExpect(jsonPath("$.nextSequence").value(5));
    }

    @Test
    @Transactional
    @org.springframework.security.test.context.support.WithMockUser(roles = "ADMIN")
    void aRescheduleCannotOverwriteAnotherOrganisersBooking() throws Exception {
        Long a = teams.create(new TeamRequest("Valley", "VA", "Ravi")).id();
        Long b = teams.create(new TeamRequest("Park", "PK", "Uma")).id();
        var match = matches.create(new MatchRequest(a, b, null, null, 5));
        String path = "/api/matches/" + match.id() + "/schedule?expected=" + match.nextSequence();
        var body = objectMapper.writeValueAsBytes(java.util.Map.of(
                "venue", "College Oval", "scheduledAt", "2028-01-08T10:30"));
        mockMvc.perform(put(path).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.venue").value("College Oval"));
        mockMvc.perform(put(path).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isConflict());
    }

    private record LoginPayload(String username, String password) {}
}
