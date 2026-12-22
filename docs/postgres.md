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
mvn -f backend/pom.xml -Dtest=PostgresMigrationTest test
```

The test creates a fresh schema each time. Use a disposable instance and retire it after testing. For the app, use the existing admin and JWT settings and launch Spring Boot with the postgres profile. Sample data stays off. For a confirmed Supabase development project use its direct or session JDBC endpoint with certificate verification and a trusted CA. Do not use the transaction pool for migrations.

## Checks and rollback

1. Record the source table counts, innings totals and standings from a synthetic MySQL fixture. Keep the source unchanged.
2. Load the fixture in dependency order, starting with teams, players and matches, followed by innings and ball events. Preserve IDs, reset identity sequences after explicit inserts and check UTC event times separately from local fixture times.
3. Compare counts and run `backend/verify-postgres.sql`. All validation queries must return no rows. Compare public scorecards and standings. Record and undo a delivery on the development copy and check both browsers.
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
