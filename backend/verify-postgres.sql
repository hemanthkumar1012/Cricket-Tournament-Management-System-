-- Run on the development copy after import. Each query should return zero rows.
SELECT m.id, m.next_sequence, MAX(b.sequence_number) AS last_delivery
FROM cricpulse.matches m JOIN cricpulse.ball_events b ON b.match_id = m.id
GROUP BY m.id HAVING m.next_sequence <= MAX(b.sequence_number);

SELECT i.id, i.match_id
FROM cricpulse.innings i LEFT JOIN cricpulse.ball_events b ON b.innings_id = i.id
GROUP BY i.id
HAVING i.runs <> COALESCE(SUM(b.runs_off_bat + b.extra_runs), 0)
    OR i.extras <> COALESCE(SUM(b.extra_runs), 0)
    OR i.wickets <> COUNT(*) FILTER (WHERE b.is_wicket)
    OR i.legal_balls <> COUNT(*) FILTER (WHERE b.extra_type NOT IN ('WIDE', 'NO_BALL'))
    OR BOOL_OR(i.match_id <> b.match_id);

SELECT chase.id FROM cricpulse.innings chase
LEFT JOIN cricpulse.innings first_innings
  ON first_innings.match_id = chase.match_id AND first_innings.innings_number = 1
WHERE chase.innings_number = 2
  AND (first_innings.id IS NULL OR chase.target IS DISTINCT FROM first_innings.runs + 1);

SELECT m.id FROM cricpulse.matches m
LEFT JOIN cricpulse.matches next_match ON next_match.id = m.advanced_to
WHERE m.advanced_to IS NOT NULL AND
    (m.status <> 'COMPLETED' OR next_match.cup_name IS DISTINCT FROM m.cup_name OR
     next_match.overs_per_innings <> m.overs_per_innings OR
     m.scheduled_at IS NULL OR next_match.scheduled_at IS NULL OR next_match.scheduled_at <= m.scheduled_at OR
     next_match.cup_attempt IS DISTINCT FROM
       CASE WHEN m.winner_id IS NULL THEN m.cup_attempt + 1 ELSE 1 END OR
     (m.winner_id IS NULL AND (next_match.team1_id <> m.team1_id OR next_match.team2_id <> m.team2_id)) OR
     (m.winner_id IS NOT NULL AND m.winner_id IS DISTINCT FROM
       CASE WHEN m.cup_slot % 2 = 0 THEN next_match.team1_id ELSE next_match.team2_id END) OR
     next_match.cup_slot IS DISTINCT FROM
       CASE WHEN m.winner_id IS NULL THEN m.cup_slot ELSE m.cup_slot / 2 END);

-- The first fixture in a slot has no predecessor or two winners. A replay has one tie.
SELECT n.id FROM cricpulse.matches n
LEFT JOIN cricpulse.matches m ON m.advanced_to = n.id
WHERE n.cup_name IS NOT NULL
GROUP BY n.id
HAVING (n.cup_attempt > 1 AND COUNT(m.id) <> 1)
    OR (n.cup_attempt = 1 AND COUNT(m.id) NOT IN (0, 2));

-- Older innings may have no saved limit. Never infer historic squad sizes during import.
SELECT id FROM cricpulse.innings WHERE wicket_limit IS NOT NULL
AND (wicket_limit NOT BETWEEN 1 AND 10 OR wickets > wicket_limit);

-- An imported innings must belong to the two sides in its fixture.
SELECT i.id FROM cricpulse.innings i JOIN cricpulse.matches m ON m.id = i.match_id
WHERE i.batting_team_id = i.bowling_team_id
   OR i.batting_team_id NOT IN (m.team1_id, m.team2_id)
   OR i.bowling_team_id NOT IN (m.team1_id, m.team2_id)
   OR i.innings_number NOT IN (1, 2);

-- Player foreign keys alone cannot detect a player imported into the wrong squad.
SELECT b.id FROM cricpulse.ball_events b
JOIN cricpulse.innings i ON i.id = b.innings_id
JOIN cricpulse.players s ON s.id = b.striker_id
JOIN cricpulse.players n ON n.id = b.non_striker_id
JOIN cricpulse.players p ON p.id = b.bowler_id
WHERE b.striker_id = b.non_striker_id OR s.team_id <> i.batting_team_id
   OR n.team_id <> i.batting_team_id OR p.team_id <> i.bowling_team_id
   OR b.player_out_id NOT IN (b.striker_id, b.non_striker_id)
   OR b.is_wicket <> (b.player_out_id IS NOT NULL)
   OR b.is_wicket <> (b.dismissal_type IS NOT NULL);

-- Reconstruct ball positions from legal deliveries. A correction can leave a sequence gap.
WITH deliveries AS (
    SELECT id, over_number, ball_in_over,
           COUNT(*) FILTER (WHERE extra_type NOT IN ('WIDE', 'NO_BALL')) OVER (
               PARTITION BY innings_id ORDER BY sequence_number
               ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
           ) AS legal_before
    FROM cricpulse.ball_events
)
SELECT id FROM deliveries
WHERE over_number <> legal_before / 6 + 1 OR ball_in_over <> legal_before % 6 + 1;

SELECT id FROM cricpulse.ball_events
WHERE runs_off_bat NOT BETWEEN 0 AND 6 OR extra_runs NOT BETWEEN 0 AND 100
   OR over_number NOT BETWEEN 1 AND 50 OR ball_in_over NOT BETWEEN 1 AND 6
   OR sequence_number <= 0;

SELECT id FROM cricpulse.matches WHERE NOT (
    team1_id <> team2_id AND overs_per_innings BETWEEN 1 AND 50
    AND (winner_id IS NULL OR winner_id IN (team1_id, team2_id))
    AND (toss_winner_id IS NULL OR toss_winner_id IN (team1_id, team2_id))
    AND (toss_decision IS NULL) = (toss_winner_id IS NULL)
    AND (toss_decision IS NULL OR toss_decision IN ('BAT', 'BOWL'))
);

SELECT id FROM cricpulse.innings WHERE NOT (
    innings_number IN (1, 2) AND batting_team_id <> bowling_team_id
    AND runs >= extras AND extras >= 0 AND legal_balls BETWEEN 0 AND 300
    AND wickets BETWEEN 0 AND COALESCE(wicket_limit, 10)
    AND (wicket_limit IS NULL OR wicket_limit BETWEEN 1 AND 10)
    AND ((innings_number = 1 AND target IS NULL) OR
         (innings_number = 2 AND target IS NOT NULL AND target > 0))
);

SELECT id FROM cricpulse.ball_events WHERE NOT (
    (extra_type = 'NONE' AND extra_runs = 0)
    OR (extra_type IN ('WIDE', 'BYE', 'LEG_BYE') AND runs_off_bat = 0 AND extra_runs > 0)
    OR (extra_type = 'NO_BALL' AND extra_runs > 0 AND (runs_off_bat = 0 OR extra_runs = 1))
);

SELECT id FROM cricpulse.ball_events WHERE NOT (
    striker_id <> non_striker_id AND (
        (NOT is_wicket AND dismissal_type IS NULL AND player_out_id IS NULL)
        OR (is_wicket AND player_out_id IS NOT NULL AND dismissal_type IS NOT NULL
            AND player_out_id IN (striker_id, non_striker_id)
            AND (dismissal_type = 'RUN_OUT' OR
                 (player_out_id = striker_id AND runs_off_bat = 0 AND
                  ((extra_type = 'NONE' AND dismissal_type IN ('BOWLED', 'CAUGHT', 'LBW', 'HIT_WICKET', 'STUMPED'))
                   OR (extra_type = 'WIDE' AND extra_runs = 1 AND dismissal_type IN ('STUMPED', 'HIT_WICKET'))))))
    )
);

-- Check the first event that should have ended play, including a chase won off a wide.
WITH progress AS (
    SELECT b.id, i.target, i.wicket_limit, m.overs_per_innings,
           SUM(b.runs_off_bat + b.extra_runs) OVER prior AS runs_before,
           COUNT(*) FILTER (WHERE b.is_wicket) OVER prior AS wickets_before,
           COUNT(*) FILTER (WHERE b.extra_type NOT IN ('WIDE', 'NO_BALL')) OVER prior AS balls_before
    FROM cricpulse.ball_events b
    JOIN cricpulse.innings i ON i.id = b.innings_id
    JOIN cricpulse.matches m ON m.id = i.match_id
    WINDOW prior AS (PARTITION BY i.id ORDER BY b.sequence_number
                     ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING)
)
SELECT id FROM progress WHERE runs_before >= target OR balls_before >= overs_per_innings * 6
    OR wickets_before >= COALESCE(wicket_limit, 10);

SELECT id FROM cricpulse.matches WHERE NOT (
    (cup_name IS NULL AND cup_slot IS NULL AND cup_attempt IS NULL AND advanced_to IS NULL)
    OR (cup_name IS NOT NULL AND btrim(cup_name) <> ''
        AND cup_slot IS NOT NULL AND cup_slot BETWEEN 1 AND 15
        AND cup_attempt IS NOT NULL AND cup_attempt >= 1
        AND (advanced_to IS NULL OR advanced_to <> id))
);

SELECT id FROM cricpulse.matches WHERE NOT (
    next_sequence > 0 AND current_innings BETWEEN 0 AND 2
    AND status IN ('SCHEDULED', 'LIVE', 'INNINGS_BREAK', 'COMPLETED', 'ABANDONED')
    AND (winner_id IS NULL OR status = 'COMPLETED')
    AND (status <> 'ABANDONED' OR cup_name IS NULL)
);

-- A dismissal can leave one end vacant while the scorer selects the incoming batter.
SELECT i.id FROM cricpulse.innings i
LEFT JOIN cricpulse.players s ON s.id = i.current_striker_id
LEFT JOIN cricpulse.players n ON n.id = i.current_non_striker_id
LEFT JOIN cricpulse.players b ON b.id = i.current_bowler_id
WHERE i.current_striker_id = i.current_non_striker_id
   OR s.team_id <> i.batting_team_id OR n.team_id <> i.batting_team_id
   OR b.team_id <> i.bowling_team_id;

-- A change within an over or the same bowler in consecutive overs needs review.
WITH overs AS (
    SELECT innings_id, over_number, MIN(bowler_id) AS bowler, COUNT(DISTINCT bowler_id) AS bowlers
    FROM cricpulse.ball_events GROUP BY innings_id, over_number
), pairs AS (
    SELECT *, LAG(bowler) OVER (PARTITION BY innings_id ORDER BY over_number) AS previous
    FROM overs
)
SELECT innings_id, over_number FROM pairs WHERE bowlers > 1 OR bowler = previous;

SELECT id FROM cricpulse.players WHERE btrim(name) = ''
   OR player_role NOT IN ('BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKET_KEEPER');

SELECT id FROM cricpulse.teams WHERE btrim(team_name) = '' OR btrim(captain) = '';

-- Check the batting order against the toss.
SELECT i.id FROM cricpulse.innings i JOIN cricpulse.matches m ON i.match_id = m.id
WHERE i.innings_number = 1 AND m.toss_winner_id IS NOT NULL
  AND (i.batting_team_id = m.toss_winner_id) <> (m.toss_decision = 'BAT');

-- Check that the teams change ends for the chase.
SELECT chase.id FROM cricpulse.innings chase JOIN cricpulse.innings first
  ON first.match_id = chase.match_id AND first.innings_number = 1
WHERE chase.innings_number = 2 AND chase.batting_team_id <> first.bowling_team_id;

-- Check league winners against both innings.
SELECT m.id FROM cricpulse.matches m
LEFT JOIN cricpulse.innings a ON a.match_id = m.id AND a.innings_number = 1
LEFT JOIN cricpulse.innings b ON b.match_id = m.id AND b.innings_number = 2
WHERE m.status = 'COMPLETED' AND m.cup_name IS NULL
  AND (a.completed IS NOT TRUE OR b.completed IS NOT TRUE OR m.winner_id IS DISTINCT FROM
       CASE WHEN a.runs > b.runs THEN a.batting_team_id WHEN b.runs > a.runs THEN b.batting_team_id END);

-- Check innings completion against the match limits.
SELECT i.id FROM cricpulse.innings i JOIN cricpulse.matches m ON m.id = i.match_id
WHERE i.legal_balls > m.overs_per_innings * 6
   OR (NOT i.completed AND (i.runs >= i.target OR i.wickets >= i.wicket_limit
                           OR i.legal_balls = m.overs_per_innings * 6));

-- Check simultaneous ground bookings.
SELECT scheduled_at, lower(btrim(venue)), count(*) FROM cricpulse.matches
WHERE status <> 'ABANDONED' AND scheduled_at IS NOT NULL AND btrim(venue) <> ''
GROUP BY scheduled_at, lower(btrim(venue)) HAVING count(*) > 1;

-- Check both team columns for overlapping start times.
WITH bookings AS (
    SELECT m.scheduled_at, side.team_id FROM cricpulse.matches m
    CROSS JOIN LATERAL (VALUES (m.team1_id), (m.team2_id)) AS side(team_id)
    WHERE m.scheduled_at IS NOT NULL AND m.status <> 'ABANDONED'
)
SELECT scheduled_at, team_id, count(*) FROM bookings
GROUP BY scheduled_at, team_id HAVING count(*) > 1;

-- Check that dismissed players have left the crease.
SELECT DISTINCT i.id FROM cricpulse.innings i
JOIN cricpulse.ball_events b ON b.innings_id = i.id
WHERE b.is_wicket AND b.player_out_id IN (i.current_striker_id, i.current_non_striker_id);

-- Check that a chase starts only after the first innings closes.
SELECT b.id FROM cricpulse.innings b JOIN cricpulse.innings a ON a.match_id = b.match_id
WHERE b.innings_number = 2 AND a.innings_number = 1 AND NOT a.completed;

-- Check that a washout has no deliveries.
SELECT DISTINCT m.id FROM cricpulse.matches m
JOIN cricpulse.ball_events b ON b.match_id = m.id
WHERE m.status = 'ABANDONED';

-- Check that a completed chase has no wicket on the winning delivery.
SELECT b.id FROM cricpulse.ball_events b
JOIN cricpulse.innings i ON i.id = b.innings_id
WHERE i.runs >= i.target AND b.is_wicket
  AND b.sequence_number = (SELECT MAX(sequence_number) FROM cricpulse.ball_events WHERE innings_id = i.id);

-- Check the innings pointer before validating ck_fixture_innings.
SELECT id FROM cricpulse.matches
WHERE (status IN ('SCHEDULED', 'ABANDONED') AND current_innings <> 0)
   OR (status = 'LIVE' AND current_innings NOT IN (1, 2));

-- Check that a live fixture has an open current innings.
SELECT m.id FROM cricpulse.matches m
LEFT JOIN cricpulse.innings i ON i.match_id = m.id AND i.innings_number = m.current_innings
WHERE m.status = 'LIVE' AND (i.id IS NULL OR i.completed);

-- Check the innings break before opening the chase.
SELECT m.id FROM cricpulse.matches m
LEFT JOIN cricpulse.innings i ON i.match_id = m.id AND i.innings_number = 1
LEFT JOIN cricpulse.innings chase ON chase.match_id = m.id AND chase.innings_number = 2
WHERE m.status = 'INNINGS_BREAK' AND (i.completed IS NOT TRUE OR chase.id IS NULL
    OR chase.completed OR EXISTS (SELECT 1 FROM cricpulse.ball_events b WHERE b.innings_id = chase.id));

-- Check that delivery sequences respect the innings order.
SELECT i.match_id FROM cricpulse.innings i JOIN cricpulse.ball_events b ON b.innings_id = i.id
GROUP BY i.match_id
HAVING MAX(b.sequence_number) FILTER (WHERE i.innings_number = 1)
    >= MIN(b.sequence_number) FILTER (WHERE i.innings_number = 2);

-- Check the selected bowler against the last delivery.
WITH latest AS (
    SELECT DISTINCT ON (innings_id) innings_id, bowler_id, ball_in_over, extra_type
    FROM cricpulse.ball_events ORDER BY innings_id, sequence_number DESC
)
SELECT i.id FROM cricpulse.innings i JOIN latest b ON b.innings_id = i.id
WHERE i.current_bowler_id IS NOT NULL AND NOT i.completed
  AND CASE WHEN b.ball_in_over = 6 AND b.extra_type NOT IN ('WIDE', 'NO_BALL')
           THEN i.current_bowler_id = b.bowler_id
           ELSE i.current_bowler_id <> b.bowler_id END;

-- Check strike rotation between deliveries.
WITH ends AS (
    SELECT id, striker_id, non_striker_id, player_out_id,
           LEAD(striker_id) OVER deliveries AS next_striker,
           LEAD(non_striker_id) OVER deliveries AS next_partner,
           (runs_off_bat + extra_runs - CASE WHEN extra_type IN ('WIDE', 'NO_BALL') THEN 1 ELSE 0 END
            + CASE WHEN ball_in_over = 6 AND extra_type NOT IN ('WIDE', 'NO_BALL') THEN 1 ELSE 0 END) % 2 = 1 AS swap
    FROM cricpulse.ball_events
    WINDOW deliveries AS (PARTITION BY innings_id ORDER BY sequence_number)
)
SELECT id FROM ends WHERE
    (striker_id IS DISTINCT FROM player_out_id AND striker_id <> CASE WHEN swap THEN next_partner ELSE next_striker END)
 OR (non_striker_id IS DISTINCT FROM player_out_id AND non_striker_id <> CASE WHEN swap THEN next_striker ELSE next_partner END);

-- Check that imported live games have a recorded toss.
SELECT id FROM cricpulse.matches
WHERE status IN ('LIVE', 'INNINGS_BREAK') AND toss_winner_id IS NULL;

-- Check that both ends are occupied after a live delivery without a wicket.
SELECT i.id FROM cricpulse.innings i
JOIN cricpulse.matches m ON m.id = i.match_id AND m.current_innings = i.innings_number
JOIN LATERAL (
    SELECT is_wicket FROM cricpulse.ball_events WHERE innings_id = i.id
    ORDER BY sequence_number DESC LIMIT 1
) last_ball ON true
WHERE m.status = 'LIVE' AND NOT i.completed AND NOT last_ball.is_wicket
  AND (i.current_striker_id IS NULL OR i.current_non_striker_id IS NULL);

-- Check for cup names that differ only in case or outer spaces.
SELECT upper(btrim(cup_name)) AS cup, count(DISTINCT cup_name)
FROM cricpulse.matches WHERE cup_name IS NOT NULL
GROUP BY upper(btrim(cup_name)) HAVING count(DISTINCT cup_name) > 1;

-- Check that both teams have enough players for the saved wicket limit.
SELECT i.id FROM cricpulse.innings i
WHERE i.wicket_limit IS NOT NULL AND (
    i.wicket_limit >= (SELECT count(*) FROM cricpulse.players p WHERE p.team_id = i.batting_team_id)
    OR NOT EXISTS (SELECT 1 FROM cricpulse.players p WHERE p.team_id = i.bowling_team_id)
);

-- Check for innings closed before the target, last wicket or final ball.
SELECT i.id FROM cricpulse.innings i JOIN cricpulse.matches m ON m.id = i.match_id
WHERE i.completed AND i.wickets < i.wicket_limit AND i.legal_balls < 6 * m.overs_per_innings
  AND (i.target IS NULL OR i.runs < i.target);

-- Check the innings pointer during the interval and after a league result.
SELECT id FROM cricpulse.matches
WHERE (status = 'INNINGS_BREAK' OR (status = 'COMPLETED' AND cup_name IS NULL))
  AND current_innings <> 2;

-- Check the innings that is open for scoring.
SELECT m.id FROM cricpulse.matches m
JOIN cricpulse.innings i ON i.match_id = m.id
WHERE m.status = 'LIVE' AND i.innings_number <> m.current_innings AND NOT i.completed;

-- A run-out can dismiss the non-striker. Check both ends on every subsequent delivery.
WITH departures AS (
    SELECT innings_id, player_out_id, MIN(sequence_number) AS dismissed_at
    FROM cricpulse.ball_events WHERE is_wicket GROUP BY innings_id, player_out_id
)
SELECT b.id FROM cricpulse.ball_events b
JOIN departures d ON b.innings_id = d.innings_id AND b.sequence_number > d.dismissed_at
WHERE d.player_out_id IN (b.striker_id, b.non_striker_id);
