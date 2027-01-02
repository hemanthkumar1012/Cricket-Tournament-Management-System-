package com.tournament;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named = "CRICPULSE_TEST_PG_PORT", matches = "[0-9]{1,5}")
class PostgresMigrationTest {
    private void checkAudit(java.sql.Statement sql, String audit, String heading, String change) throws Exception {
        int start = audit.indexOf("-- " + heading);
        assertTrue(start >= 0);
        String query = audit.substring(start, audit.indexOf(';', start));
        var savepoint = sql.getConnection().setSavepoint();
        try {
            sql.execute(change);
            try (var violations = sql.executeQuery(query)) {
                assertTrue(violations.next(), heading);
            }
        } finally {
            sql.getConnection().rollback(savepoint);
        }
    }

    @Test
    void migratesAnEmptyLocalSchemaOnlyOnce() throws Exception {
        String url = "jdbc:postgresql://127.0.0.1:" + System.getenv("CRICPULSE_TEST_PG_PORT") + "/postgres";
        String schema = "test_" + UUID.randomUUID().toString().replace("-", "");
        String password = System.getenv("CRICPULSE_TEST_PG_PASSWORD");
        Flyway flyway = Flyway.configure().dataSource(url, "tester", password)
                .locations("classpath:db/postgresql").schemas(schema).load();
        try (var connection = DriverManager.getConnection(url, "tester", password);
             var sql = connection.createStatement()) {
            assertEquals(24, flyway.migrate().migrationsExecuted);
            assertEquals(0, flyway.migrate().migrationsExecuted);
            flyway.validate();
            sql.execute("SET search_path TO " + schema);
            try (var check = sql.executeQuery("SELECT convalidated FROM pg_constraint "
                    + "WHERE conrelid = 'ball_events'::regclass AND conname = 'ck_delivery_bounds'")) {
                assertTrue(check.next());
                assertFalse(check.getBoolean(1));
            }
            sql.execute("INSERT INTO teams (team_name, captain) VALUES ('Stars', 'Asha'), ('Kings', 'Ravi')");
            assertEquals("23505", assertThrows(SQLException.class, () ->
                    sql.execute("INSERT INTO teams (team_name, captain) VALUES (' stars ', 'Dev')")).getSQLState());
            for (String column : new String[]{"team_name", "captain"}) {
                assertEquals("23514", assertThrows(SQLException.class, () ->
                        sql.execute("UPDATE teams SET " + column + " = '  ' WHERE id = 1")).getSQLState());
            }
            String identities = Files.readString(Path.of("check-identities.sql")).replace("cricpulse.", schema + ".");
            try (var aligned = sql.executeQuery(identities)) {
                assertFalse(aligned.next());
            }
            connection.setAutoCommit(false);
            sql.execute("INSERT INTO teams (id, team_name, captain) VALUES (900, 'Visitors', 'Dev')");
            try (var behind = sql.executeQuery(identities)) {
                assertTrue(behind.next());
                assertEquals("teams", behind.getString("table_name"));
            }
            connection.rollback();
            connection.setAutoCommit(true);
            sql.execute("INSERT INTO matches (team1_id, team2_id) VALUES (1, 2)");
            try (var rows = sql.executeQuery("SELECT next_sequence, status, cup_name FROM matches")) {
                assertTrue(rows.next());
                assertEquals(1, rows.getLong(1));
                assertEquals("SCHEDULED", rows.getString(2));
                assertNull(rows.getString("cup_name"));
            }
            for (String invalid : new String[]{"next_sequence = 0", "current_innings = 3", "current_innings = 1", "status = 'LIVE'",
                    "status = 'INNINGS_BREAK', current_innings = 1",
                    "status = 'UNKNOWN'", "winner_id = 1"}) {
                assertEquals("23514", assertThrows(SQLException.class, () ->
                        sql.execute("UPDATE matches SET " + invalid + " WHERE id = 1")).getSQLState());
            }
            try (var index = sql.executeQuery("SELECT to_regclass('idx_fixture_start'), to_regclass('idx_league_results'), to_regclass('idx_review_over'), to_regclass('idx_cup_lookup')")) {
                assertTrue(index.next());
                assertNotNull(index.getString(1));
                assertNotNull(index.getString(2));
                assertNotNull(index.getString(3));
                assertNotNull(index.getString(4));
            }
            String draw = "INSERT INTO matches (team1_id, team2_id, cup_name, cup_slot, cup_attempt) "
                    + "VALUES (1, 2, 'College Cup', 2, 1)";
            sql.execute(draw);
            for (String invalid : new String[]{"cup_slot = NULL", "cup_attempt = 0", "cup_slot = 16",
                    "cup_name = ' '", "advanced_to = id"}) {
                assertEquals("23514", assertThrows(SQLException.class, () ->
                        sql.execute("UPDATE matches SET " + invalid + " WHERE cup_slot = 2")).getSQLState());
            }
            assertEquals("23505", assertThrows(SQLException.class, () -> sql.execute(draw)).getSQLState());
            assertEquals("23503", assertThrows(SQLException.class, () ->
                    sql.execute("UPDATE matches SET status = 'COMPLETED', advanced_to = -1 WHERE cup_slot = 2")).getSQLState());
            sql.execute("INSERT INTO matches (team1_id, team2_id, cup_name, cup_slot, cup_attempt) "
                    + "VALUES (1, 2, 'College Cup', 2, 2)");

            assertEquals("23514", assertThrows(SQLException.class, () ->
                    sql.execute("INSERT INTO matches (team1_id, team2_id) VALUES (1, 1)")).getSQLState());
            assertEquals("23514", assertThrows(SQLException.class, () ->
                    sql.execute("UPDATE matches SET toss_decision = 'BAT' WHERE id = 1")).getSQLState());

            assertEquals("23514", assertThrows(SQLException.class, () ->
                    sql.execute("UPDATE matches SET advanced_to = (SELECT id FROM matches WHERE cup_attempt = 2) "
                            + "WHERE cup_attempt = 1")).getSQLState());

            String audit = Files.readString(Path.of("verify-postgres.sql")).replace("cricpulse.", schema + ".");
            int linkStart = audit.indexOf("SELECT m.id FROM " + schema + ".matches");
            String links = audit.substring(linkStart, audit.indexOf(';', linkStart));
            sql.execute("UPDATE matches SET scheduled_at = timestamp '2027-01-01' + cup_attempt * interval '1 day'");
            sql.execute("UPDATE matches SET status = 'COMPLETED', advanced_to = "
                    + "(SELECT id FROM matches WHERE cup_attempt = 2) WHERE cup_attempt = 1");
            try (var valid = sql.executeQuery(links)) {
                assertFalse(valid.next());
            }
            sql.execute("UPDATE matches SET cup_attempt = 3 WHERE cup_attempt = 2");
            try (var invalid = sql.executeQuery(links)) {
                assertTrue(invalid.next());
            }

            sql.execute("INSERT INTO innings (match_id, innings_number, batting_team_id, bowling_team_id) "
                    + "VALUES (1, 1, 1, 2)");
            assertEquals("23514", assertThrows(SQLException.class, () ->
                    sql.execute("UPDATE innings SET extras = 2 WHERE id = 1")).getSQLState());
            assertEquals("23514", assertThrows(SQLException.class, () ->
                    sql.execute("UPDATE innings SET wicket_limit = 2, wickets = 3 WHERE id = 1")).getSQLState());

            sql.execute("INSERT INTO players (name, player_role, team_id) VALUES "
                    + "('Asha', 'BATTER', 1), ('Maya', 'BATTER', 1), ('Ravi', 'BOWLER', 2)");
            assertEquals("23514", assertThrows(SQLException.class, () ->
                    sql.execute("UPDATE innings SET current_striker_id = 1, current_non_striker_id = 1")).getSQLState());
            for (String invalid : new String[]{"name = ' '", "player_role = 'UNKNOWN'"}) {
                assertEquals("23514", assertThrows(SQLException.class, () ->
                        sql.execute("UPDATE players SET " + invalid + " WHERE id = 1")).getSQLState());
            }
            sql.execute("UPDATE innings SET current_non_striker_id = 2");
            assertEquals("23514", assertThrows(SQLException.class, () ->
                    sql.execute("UPDATE innings SET current_bowler_id = 2")).getSQLState());
            sql.execute("INSERT INTO ball_events (match_id, innings_id, sequence_number, over_number, "
                    + "ball_in_over, striker_id, non_striker_id, bowler_id, extra_type, extra_runs, runs_off_bat) "
                    + "VALUES (1, 1, 1, 1, 1, 1, 2, 3, 'NO_BALL', 1, 4)");
            assertEquals("23514", assertThrows(SQLException.class, () ->
                    sql.execute("UPDATE ball_events SET extra_type = 'WIDE'")).getSQLState());

            assertEquals("23514", assertThrows(SQLException.class, () ->
                    sql.execute("UPDATE ball_events SET bowler_id = striker_id")).getSQLState());
            assertEquals("23503", assertThrows(SQLException.class, () ->
                    sql.execute("UPDATE ball_events SET match_id = (SELECT id FROM matches WHERE cup_attempt = 1)")).getSQLState());
            sql.execute("UPDATE ball_events SET is_wicket = true, player_out_id = 1, dismissal_type = 'HIT_WICKET', "
                    + "runs_off_bat = 0, extra_type = 'WIDE'");
            assertEquals("23514", assertThrows(SQLException.class, () ->
                    sql.execute("UPDATE ball_events SET extra_runs = 2")).getSQLState());
            sql.execute("UPDATE ball_events SET is_wicket = false, player_out_id = NULL, dismissal_type = NULL, "
                    + "extra_type = 'NO_BALL', runs_off_bat = 4");
            sql.execute("UPDATE ball_events SET is_wicket = true, player_out_id = 2, dismissal_type = 'RUN_OUT'");
            assertEquals("23514", assertThrows(SQLException.class, () ->
                    sql.execute("UPDATE ball_events SET dismissal_type = 'BOWLED'")).getSQLState());

            sql.execute("UPDATE innings SET runs = 5, extras = 1, wickets = 1 WHERE id = 1");
            sql.execute("UPDATE innings SET current_non_striker_id = NULL WHERE id = 1");
            sql.execute("UPDATE matches SET next_sequence = 2 WHERE id = 1");
            sql.execute("UPDATE matches SET cup_attempt = 2 WHERE cup_attempt = 3");
            connection.setAutoCommit(false);
            checkAudit(sql, audit, "Check the batting order against the toss.",
                    "UPDATE matches SET toss_winner_id = 2, toss_decision = 'BAT' WHERE id = 1");
            checkAudit(sql, audit, "Check that the teams change ends for the chase.",
                    "INSERT INTO innings (match_id, innings_number, batting_team_id, bowling_team_id, target) VALUES (1, 2, 1, 2, 6)");
            checkAudit(sql, audit, "Check league winners against both innings.",
                    "UPDATE matches SET status = 'COMPLETED', winner_id = 2 WHERE id = 1");
            checkAudit(sql, audit, "Check innings completion against the match limits.",
                    "UPDATE innings SET wicket_limit = 1 WHERE id = 1");
            checkAudit(sql, audit, "Check simultaneous ground bookings.",
                    "UPDATE matches SET scheduled_at = timestamp '2028-01-01', venue = 'Oval'");
            checkAudit(sql, audit, "Check both team columns for overlapping start times.",
                    "UPDATE matches SET scheduled_at = timestamp '2028-01-01'");
            checkAudit(sql, audit, "Check that dismissed players have left the crease.",
                    "UPDATE innings SET current_striker_id = 2, current_non_striker_id = NULL WHERE id = 1");
            checkAudit(sql, audit, "Check that a chase starts only after the first innings closes.",
                    "INSERT INTO innings (match_id, innings_number, batting_team_id, bowling_team_id, target) VALUES (1, 2, 2, 1, 6)");
            checkAudit(sql, audit, "Check that a washout has no deliveries.",
                    "UPDATE matches SET status = 'ABANDONED' WHERE id = 1");
            checkAudit(sql, audit, "Check that a completed chase has no wicket on the winning delivery.",
                    "UPDATE innings SET innings_number = 2, target = 5, completed = true");
            checkAudit(sql, audit, "Check that a live fixture has an open current innings.",
                    "UPDATE matches SET status = 'LIVE', current_innings = 2 WHERE id = 1");
            checkAudit(sql, audit, "Check the innings break before opening the chase.",
                    "UPDATE matches SET status = 'INNINGS_BREAK', current_innings = 2 WHERE id = 1");
            checkAudit(sql, audit, "Check that delivery sequences respect the innings order.",
                    "INSERT INTO innings (match_id, innings_number, batting_team_id, bowling_team_id, target) VALUES (1,2,2,1,6);"
                    + "UPDATE ball_events SET sequence_number = 3; "
                    + "INSERT INTO ball_events (match_id, innings_id, sequence_number, over_number, ball_in_over, "
                    + "striker_id, non_striker_id, bowler_id) SELECT 1,id,2,1,1,1,2,3 FROM innings WHERE innings_number = 2");
            checkAudit(sql, audit, "Check the selected bowler against the last delivery.",
                    "INSERT INTO players (name, player_role, team_id) VALUES ('Uma', 'BOWLER', 2); UPDATE innings SET current_bowler_id = (SELECT id FROM players WHERE name = 'Uma')");
            checkAudit(sql, audit, "Check strike rotation between deliveries.",
                    "INSERT INTO ball_events (match_id, innings_id, sequence_number, over_number, ball_in_over, striker_id, non_striker_id, bowler_id) VALUES (1,1,3,1,1,2,1,3)");
            checkAudit(sql, audit, "Check that imported live games have a recorded toss.",
                    "UPDATE matches SET status = 'LIVE', current_innings = 1 WHERE id = 1");
            checkAudit(sql, audit, "Check that both ends are occupied after a live delivery without a wicket.",
                    "UPDATE matches SET status = 'LIVE', current_innings = 1 WHERE id = 1; UPDATE ball_events SET is_wicket = false, player_out_id = NULL, dismissal_type = NULL");
            checkAudit(sql, audit, "Check for cup names that differ only in case or outer spaces.",
                    "UPDATE matches SET cup_name = 'college cup' WHERE cup_attempt = 2");
            checkAudit(sql, audit, "Check that both teams have enough players for the saved wicket limit.",
                    "UPDATE innings SET wicket_limit = 2 WHERE id = 1");
            checkAudit(sql, audit, "Check for innings closed before the target, last wicket or final ball.",
                    "UPDATE innings SET wicket_limit = 2, completed = true WHERE id = 1");
            checkAudit(sql, audit, "Check the innings pointer during the interval and after a league result.",
                    "UPDATE matches SET status = 'COMPLETED', current_innings = 1 WHERE id = 1");
            checkAudit(sql, audit, "Check the innings that is open for scoring.",
                    "UPDATE matches SET status = 'LIVE', current_innings = 2 WHERE id = 1");
            String departures = audit.substring(audit.indexOf("WITH departures AS"));
            sql.execute("INSERT INTO ball_events (match_id, innings_id, sequence_number, over_number, "
                    + "ball_in_over, striker_id, non_striker_id, bowler_id) VALUES (1, 1, 4, 1, 1, 1, 2, 3)");
            try (var repeated = sql.executeQuery(departures)) {
                assertTrue(repeated.next());
            }
            connection.rollback();
            connection.setAutoCommit(true);
            assertTrue(sql.execute(audit));
            do {
                try (var violations = sql.getResultSet()) {
                    assertFalse(violations.next(), "The imported scorecard failed a reconciliation check");
                }
            } while (sql.getMoreResults());
        }
    }
}
