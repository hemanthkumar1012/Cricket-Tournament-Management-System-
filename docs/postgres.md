# Rehearsing a PostgreSQL migration

Use a new, isolated development database. MySQL remains the default. Never point this rehearsal at the live service. The PostgreSQL baseline uses the private cricpulse schema. Keep that schema outside the Supabase Data API and give access only to the backend database role.

## Local example

Supply the password through the local environment. The example assumes an empty PostgreSQL database and a local role called tester with permission to create a schema.

```sh
export SPRING_PROFILES_ACTIVE=postgres
export DATABASE_URL=jdbc:postgresql://127.0.0.1:55432/postgres
export DATABASE_USERNAME=tester
export CRICPULSE_TEST_PG_PORT=55432
export CRICPULSE_TEST_PG_PASSWORD="$DATABASE_PASSWORD"
mvn -f backend/pom.xml -Dtest=PostgresMigrationTest,PostgresCupTest test
```

Each test creates its own schema. The cup test starts Spring with the PostgreSQL profile, checks Hibernate mappings and verifies that a clash in the second fixture rolls back the whole draw. Use a disposable instance and retire it after testing. For the app, use the existing admin and JWT settings and launch Spring Boot with the postgres profile. Sample data stays off. For a confirmed Supabase development project use its direct or session JDBC endpoint with certificate verification and a trusted CA. Do not use the transaction pool for migrations.

## Checks and rollback

1. Record the source table counts, innings totals and standings from a synthetic MySQL fixture. Keep the source unchanged.
2. Load the fixture in dependency order, starting with teams, players and matches, followed by innings and ball events. Preserve IDs, reset identity sequences after explicit inserts and check UTC event times separately from local fixture times.
3. As the development schema owner, run `backend/check-identities.sql` after importing explicit IDs. Any row means the sequence is behind the highest imported ID or has never issued a value. The report does not advance sequences. Confirm the next ID with a synthetic insert in the rehearsal, including when the last value equals the highest ID. Restore the isolated snapshot if an ID collides. Compare counts and run `backend/verify-postgres.sql`. All validation queries must return no rows. Compare public scorecards and standings. Record and undo a delivery on the development copy and check both browsers.
4. If any check fails, stop the rehearsal. Restore the previous MySQL environment and remove the postgres profile from the development app. Verify counts and the last delivery again. This plan assumes no live writes have moved. Any production switch requires a separate backup, write freeze, reconciliation and approval.

### Knockout draw

PostgreSQL V2 and MySQL V4 add four nullable columns to matches. Existing fixtures stay outside the draw. Run the migration on an isolated development copy and verify that existing fixtures still have a null cup name. Check the links between rounds with the validation query after scoring a test cup.

Before enabling cup writes, take a development snapshot. If validation fails, stop writes and revert the application and development database to that snapshot. After cup scoring begins, preserve the new records and use a forward fix. Older builds do not enforce result locks or exclude cup matches from league points.

### Wicket limits

MySQL V5 and PostgreSQL V3 save the wicket limit at the start of each innings. Existing innings retain the roster-based calculation. On the isolated copy, check the validation query and compare standings before enabling scoring. For rollback, stop writes and restore the pre-rehearsal snapshot. Preserve any new scorecards for reconciliation first.

### Delivery order

Check an innings with a wide, a no-ball and a correction. The next legal ball must keep its original position after either extra. Missing sequence numbers after undo are valid. If the position check returns rows, compare the ordered source events before retrying the import. Do not renumber events as clients use those IDs to reconnect.

### PostgreSQL V4

The delivery check applies to new writes without scanning existing events. Review the bounds query on the isolated copy before validating the constraint. Stop the rehearsal if it reports a row. Preserve the source extract and restore the development snapshot from before V4. The default MySQL profile continues to use its own migration history and API validation.

For a small development database, start with one idle connection and a maximum of four per application instance. Set POSTGRES_POOL_SIZE to fit the development connection budget. Leave room for migration and admin sessions. Requests wait up to ten seconds for a connection.

### Render startup checks

On an isolated service, set DATABASE_URL to the external JDBC address and supply DATABASE_USERNAME and DATABASE_PASSWORD through the service environment. Only select the postgres profile for a verified PostgreSQL development project. Keep JWT_SECRET and ADMIN_PASSWORD_HASH in the secret store and set CORS_ORIGINS to the exact frontend origin.

Check that GET /api/ready returns HTTP 204 from the API host before opening the frontend. HTML from the frontend host is not a database readiness response. A refused database connection requires checking the database endpoint and network access before changing the service plan.

### Checking deliveries after import

V11 indexes dated fixtures for booking checks. Rehearse index creation on the isolated database and measure the time before planning a cutover.

V5 to V10 and V12 check new rows and updates without scanning historical rows. Run the read-only verification script on the isolated copy before validating any existing data. Review flagged bowling changes against the scorebook. If an injury required a replacement during an over, record the exception before importing that match. Check the match status and next event number before replaying any deliveries. Check missing cup positions and replay numbers against the draw. Slots 1 to 15 cover the final through the round of 16. If the check fails, stop the rehearsal, keep MySQL active and rebuild the isolated copy from the corrected export. Investigate deliveries recorded after a chase was won, the last wicket fell or the over limit was reached. A wide can win a match without increasing the legal ball count. For older innings without a saved wicket limit, check the original scorebook as well.

If a check fails, retain the query results locally for reconciliation and repeat the rehearsal in a fresh database. Leave the MySQL source and its Flyway history unchanged.

### Connection failures

The Render blueprint allows two extra Flyway connection attempts and a five-second pool wait. These settings help with brief interruptions. Persistent connection refusals require checking the selected database host, port and network access. Never print the JDBC URL or credentials in logs. A successful readiness response now checks access to the match schema without reading a fixture.

V13 indexes league results by fixture time and match number. On an isolated copy, compare the order of fixtures with identical start times and confirm that undated matches follow dated matches.

V14 checks player names and roles on new writes. Resolve any blank names or unsupported roles against the team sheet before validating historical rows. Keep MySQL active if any check fails.

V15 checks that team and captain names are present. Correct missing names in the source export and repeat the rehearsal in a fresh schema. Do not edit Flyway history to undo a failed import.

The Render blueprint gives Hikari two seconds to validate a pooled connection within the five-second wait. DB_VALIDATION_MS applies to connections already in the pool. It cannot resolve a refused connection at startup. Keep it below DB_POOL_WAIT_MS during rehearsals.

### Team names before V16

On the isolated copy, run this check before applying V16 or loading a new export. Use the source staging table in place of cricpulse.teams when checking an export.

```sql
SELECT upper(btrim(team_name)), count(*) FROM cricpulse.teams
GROUP BY upper(btrim(team_name)) HAVING count(*) > 1;
```

V16 prevents concurrent registrations that differ only by case or surrounding spaces. If any group has more than one team, check the IDs and fixtures with the organiser. Preserve both records until the correct names are confirmed. Restore the pre-rehearsal snapshot if validation fails and leave MySQL active.

V17 indexes individual over reviews. Compare plans for the busiest innings on the development copy. Keep the existing innings and sequence index for history pages that span several overs.

### Rehearse V18 on a disposable copy

V18 allows hit wicket off a single wide under MCC Law 22.9. Run the import audit, score this dismissal and undo it. Check that the wide adds one run and no legal ball. Keep MySQL active. If the rehearsal fails, restore the pre-V18 development snapshot and use the matching previous build. Earlier releases cannot accept these dismissals.

V19 links each delivery to its own innings and fixture together. Run the totals audit before validating fk_delivery_fixture on the development copy. If a match ID disagrees, check the source scorebook before reimporting. Never move a ball to another match just to pass the check.

### Verify the current innings after importing fixtures

V21 checks new writes while leaving existing rows for review. A scheduled fixture or a washout before play has no current innings. A live game must point to the first or second innings. Run the pointer and live fixture queries together on the isolated copy. Compare each flagged game with the last saved delivery before validating the constraint. If scoring or undo fails, pause the rehearsal and restore the development snapshot from before V21. Keep the MySQL service unchanged.

### Check cup bookings on the isolated copy

V22 indexes the case-insensitive cup lookup. Compare the query plan for an existing cup name before and after migration. Try booking the same cup in a different case and confirm that no fixture is added. Small development tables may still use a sequential scan. If a rehearsal fails, stop writes and restore the pre-migration development snapshot and its matching build.

V23 protects the link to a replay or the next round. The source fixture must be complete. Run the cup link and predecessor checks in the import audit before validating ck_cup_progress. Rehearse both a tie and a win. If the next round is missing or appears twice, keep MySQL active and restore the isolated snapshot from before V23.

V24 requires new intervals to point to the chase. Check the innings pointer and both innings in the import audit before validating `ck_interval_chase`. Rehearse the break and undo the last ball of the first innings. If the pointer does not return to the first innings, keep MySQL active and restore the development snapshot taken before V24.

## Review possible namesakes

Use this report alongside the import checks. Confirm player IDs with the organiser before attributing a score. Two players may have the same name and role, so these rows do not by themselves indicate a failed import.

```sql
SELECT team_id, lower(btrim(name)), player_role, array_agg(id ORDER BY id) AS player_ids
FROM cricpulse.players
GROUP BY team_id, lower(btrim(name)), player_role HAVING count(*) > 1;
```
