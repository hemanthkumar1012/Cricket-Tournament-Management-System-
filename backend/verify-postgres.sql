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
    (next_match.cup_name IS DISTINCT FROM m.cup_name OR
     next_match.cup_slot IS DISTINCT FROM
       CASE WHEN m.winner_id IS NULL THEN m.cup_slot ELSE m.cup_slot / 2 END);
