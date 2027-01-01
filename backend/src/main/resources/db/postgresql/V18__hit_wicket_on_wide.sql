-- Law 22.9 permits hit wicket off a wide. Replace the check in one transaction.
ALTER TABLE ball_events DROP CONSTRAINT ck_dismissal_details;
ALTER TABLE ball_events ADD CONSTRAINT ck_dismissal_details CHECK (
    striker_id <> non_striker_id AND (
        (NOT is_wicket AND dismissal_type IS NULL AND player_out_id IS NULL)
        OR (is_wicket AND player_out_id IS NOT NULL AND dismissal_type IS NOT NULL
            AND player_out_id IN (striker_id, non_striker_id)
            AND (dismissal_type = 'RUN_OUT' OR
                 (player_out_id = striker_id AND runs_off_bat = 0 AND
                  ((extra_type = 'NONE' AND dismissal_type IN ('BOWLED', 'CAUGHT', 'LBW', 'HIT_WICKET', 'STUMPED'))
                   OR (extra_type = 'WIDE' AND extra_runs = 1 AND dismissal_type IN ('STUMPED', 'HIT_WICKET'))))))
    )
) NOT VALID;
