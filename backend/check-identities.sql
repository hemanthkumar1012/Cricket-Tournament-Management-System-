-- Run as the owner of the isolated import. Reading the sequence does not advance it.
WITH imported(table_name, highest_id) AS (
    SELECT 'teams', max(id) FROM cricpulse.teams
    UNION ALL SELECT 'players', max(id) FROM cricpulse.players
    UNION ALL SELECT 'matches', max(id) FROM cricpulse.matches
    UNION ALL SELECT 'innings', max(id) FROM cricpulse.innings
    UNION ALL SELECT 'ball_events', max(id) FROM cricpulse.ball_events
)
SELECT table_name, highest_id
FROM imported
WHERE highest_id IS NOT NULL AND COALESCE(
    pg_sequence_last_value(pg_get_serial_sequence('cricpulse.' || table_name, 'id')::regclass), 0
) < highest_id;
