# CricPulse — Live Cricket Scoring

CricPulse is a tournament-owned, ball-by-ball cricket scoring application. An administrator manages teams and fixtures, records every delivery from the scorer console, and publishes an automatically updated public match centre and points table.

## Links

- **Live app (Vercel):** https://cricket-tournament-ashen.vercel.app
- **API (Render):** https://cricket-tournament-management-system-d1oh.onrender.com
- **Swagger UI:** https://cricket-tournament-management-system-d1oh.onrender.com/swagger-ui.html
- **OpenAPI JSON:** https://cricket-tournament-management-system-d1oh.onrender.com/v3/api-docs


## Product capabilities

- Team registration, player squads and fixture scheduling.
- Toss, innings setup, batter and bowler selection.
- Ball-by-ball scoring for runs, wides, no-balls, byes, leg-byes and wickets.
- Public match centre with live score, overs, CRR/RRR, batting and bowling cards, partnership, last 12 balls, commentary and fall of wickets.
- Undo latest delivery with scorecards and match state recalculated from the remaining ball events.
- Points table recalculated from completed matches, with wins, losses, ties/no-results, points and net run rate.
- Public GET routes and SSE streams; all write operations require an administrator JWT.
- Optional four-second demo replay for a continuously active showcase match.

## Architecture

```mermaid
flowchart LR
    Viewer[Public viewers] --> Vercel[React + Vite on Vercel]
    Scorer[Admin scorer on phone] --> Vercel
    Vercel -->|REST / SSE| API[Spring Boot 3.4 · Java 21 on Render]
    API --> Engine[Scoring engine]
    Engine --> Events[(Ball events)]
    API --> DB[(MySQL)]
    Events --> API
    API -->|SSE: score and commentary| Viewer
    API -->|SSE: standings| Vercel
```

**Spring Boot is the only application backend.** The former FastAPI/Cricbuzz scraper and Vercel `/api` rewrite have been removed. The Vite app calls the Spring Boot API through `VITE_API_BASE_URL`; during local Vite development, `/api` is proxied to port `10000`.

### Backend structure

- `entity/`: Team, Player, Match, Innings, BallEvent and cricket enums.
- `repository/`: Spring Data JPA repositories.
- `scoring/ScoringEngine.java`: pure Java calculation of scorecards, overs, run rates, wickets, partnerships, fall of wickets and recent balls.
- `service/MatchService.java`: validates match transitions, records or undoes a delivery, recalculates innings and publishes committed events.
- `service/StandingsService.java`: derives points and NRR from completed match innings.
- `realtime/RealtimeEventService.java`: thread-safe SSE emitter registry and heartbeats.
- `security/`: stateless JWT verification and login support.
- `resources/db/migration/`: Flyway schema migrations.

## How live scoring works

1. The admin creates a fixture, records the toss and selects the opening striker, non-striker and bowler.
2. Each ball is stored as a `BallEvent` with a match-wide sequence number and innings/over/batter/bowler context.
3. The scoring engine recalculates innings figures from stored delivery rows. The summary columns on `Innings` are projections for queries and standings; ball events remain the source of truth.
4. After the database transaction commits, the service publishes a typed SSE event with the updated `MatchView`. The match stream uses the ball sequence as its event ID and accepts `Last-Event-ID` on reconnect. After more than six missed revisions, the server sends the latest scorecard once. Earlier deliveries remain available in commentary.
5. The public Match Centre listens with `EventSource`. After repeated stream failures it falls back to polling the match endpoint every five seconds.
6. When the match finishes, the points table is recalculated and a standings SSE event is broadcast. Undo deletes the most recent delivery, reconstructs the score and publishes an `undo` event.

### Cricket rules implemented

- Wides and no-balls are not legal deliveries and include the one-run penalty in `extraRuns`; no-ball bat runs are credited to the striker.
- Byes and leg-byes are extras and count as legal deliveries.
- Strike rotates on odd completed runs (including runs taken as extras) and at the end of a completed over. The no-ball/wide penalty itself is not treated as a completed run.
- An over contains six legal deliveries. The same bowler cannot bowl consecutive overs.
- An innings ends when the side is all out (one fewer wicket than the registered players), the legal-ball quota is used, or the chasing side reaches its target.
- Match results are calculated as a win by runs, win by wickets, or a tie.
- Overs are represented as completed overs and remaining balls: 87 legal deliveries display as `14.3`, not `14.5`.
- For NRR, an all-out innings uses the full overs quota in the overs-faced/bowled denominator.

## REST API

All write endpoints require `Authorization: Bearer <JWT>`. Public reads and SSE are unauthenticated.

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/login` | Public | Exchange admin credentials for JWT |
| GET / POST | `/api/teams` | Public / Admin | List or create teams |
| GET | `/api/teams/{id}` | Public | Team and player roster |
| POST | `/api/teams/{id}/players` | Admin | Add a player to a team |
| GET / POST | `/api/matches` | Public / Admin | List or schedule matches |
| GET | `/api/matches/{id}` | Public | Full current match state |
| POST | `/api/matches/{id}/toss` | Admin | Record toss winner and decision |
| POST | `/api/matches/{id}/start` | Admin | Start/restart an innings with opening players |
| POST | `/api/matches/{id}/balls` | Admin | Record a delivery |
| DELETE | `/api/matches/{id}/balls/last` | Admin | Undo the latest delivery |
| GET | `/api/matches/{id}/commentary` | Public | Recent commentary and deliveries |
| GET | `/api/matches/{id}/stream` | Public SSE | Match state updates |
| GET | `/api/standings` | Public | Recalculated points table and NRR |
| GET | `/api/standings/stream` | Public SSE | Standings updates after a match finishes |

Swagger UI is available at `/swagger-ui.html`.

## Run locally with Docker Compose

Requirements: Docker Desktop / Docker Engine with Compose.

1. Copy the root environment template and replace its placeholders:

   ```bash
   cp .env.example .env
   ```

2. Set `DATABASE_PASSWORD`, a random `JWT_SECRET` of at least 32 characters, and `ADMIN_PASSWORD_HASH` to a BCrypt hash of your chosen admin password. Do not commit `.env`.

3. Start MySQL, Spring Boot and the frontend:

   ```bash
   docker compose up --build
   ```

4. Open `http://localhost`. The API is available at `http://localhost:10000`; Swagger is at `http://localhost:10000/swagger-ui.html`.

The MySQL data is persisted in the `db_data` volume. Flyway applies migrations on backend startup. To reset the local database, stop the stack and remove the volume with `docker compose down -v`.

### Run services without Docker

**Backend**

- Java 21 and Maven are required.
- Create a MySQL database and export the variables from `backend/.env.example` in your shell or IDE run configuration.
- Run:

  ```bash
  cd backend
  mvn test
  mvn spring-boot:run
  ```

**Frontend**

- Node.js 20 or later is required.
- Copy `frontend/.env.example` to `frontend/.env.local`. Leave `VITE_API_BASE_URL` blank to use the Vite proxy.
- Run:

  ```bash
  cd frontend
  npm install
  npm test
  npm run dev
  ```

Vite opens at `http://localhost:5173`.

## Tests

- Backend: `mvn -f backend/pom.xml test`
  - Scoring-engine unit tests cover extras, legal balls, overs, innings completion, target chase, batter/bowler figures, strike changes and consecutive-bowler validation.
  - Standings tests cover NRR conversion, the all-out quota and recalculation without double-counting a completed match.
  - MockMvc integration tests cover public GETs, unauthenticated write rejection and JWT login/write access using an in-memory H2 database.
- Frontend: `npm --prefix frontend test` (Vitest).
  - Score-formatting tests cover overs, rates, delivery labels and ball-chip tones.
- CI runs both test suites and a Vite production build on every push to `main` / `live-scoring` and every pull request to `main`.

## Environment variables

| Variable | Used by | Description |
|---|---|---|
| `DATABASE_URL` | Backend | JDBC MySQL URL |
| `DATABASE_USERNAME` | Backend | Database user |
| `DATABASE_PASSWORD` | Backend / Compose | Database password |
| `PORT` | Backend | HTTP port; Render supplies this |
| `JWT_SECRET` | Backend | HMAC signing secret; use at least 32 random characters |
| `JWT_EXPIRATION_MS` | Backend | Token lifetime in milliseconds (default 12 hours) |
| `ADMIN_USERNAME` | Backend | Admin login name |
| `ADMIN_PASSWORD_HASH` | Backend | BCrypt hash, never a plaintext password |
| `CORS_ORIGINS` | Backend | Comma-separated allowed frontend origins |
| `DEMO_MODE` | Backend | Enables the four-second demo match replay |
| `VITE_API_BASE_URL` | Frontend | Deployed Spring Boot API base URL; blank uses Vite proxy |

## Deployment

### Backend — Render

1. Connect this repository to Render and use the included `render.yaml` blueprint.
2. Set `DATABASE_URL`, `DATABASE_USERNAME` and `DATABASE_PASSWORD` to the JDBC MySQL-compatible database credentials.
3. Set `JWT_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `CORS_ORIGINS` and `DEMO_MODE` in the Render service environment.
4. Wait for the Flyway migrations and `/api/teams` health check to succeed.

The database itself is external to Render. Configure a MySQL-compatible managed database (for example TiDB Cloud Serverless or Aiven) and use its JDBC connection details; enable the TLS/SSL options required by the provider.

### Frontend — Vercel

1. Import the repository into Vercel. Keep the repository root as the project root so the root `vercel.json` build configuration is used.
2. Set `VITE_API_BASE_URL` to the deployed Render service URL, without a trailing slash.
3. Add the Vercel deployment domain to the backend `CORS_ORIGINS`.
4. Deploy and verify the public match centre, admin login and scorer console.

## Screenshots

The repository has not yet captured browser screenshots of the running Match Centre or Scorer Console. Capture them after the first successful local or hosted run and add them as `docs/screenshots/match-centre.png` and `docs/screenshots/scorer-console.png`; do not use mockups as production screenshots.

### Demo data

New installations start without sample teams. Use the browser practice tournament to try scoring. To initialise an empty, isolated local database with examples, set `SEED_DATA=true` before the first start. Leave both `SEED_DATA` and `DEMO_MODE` disabled for a real tournament.
