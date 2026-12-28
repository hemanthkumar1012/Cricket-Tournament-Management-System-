ALTER TABLE matches ADD CONSTRAINT ck_score_state CHECK (
    next_sequence > 0 AND current_innings BETWEEN 0 AND 2
    AND status IN ('SCHEDULED', 'LIVE', 'INNINGS_BREAK', 'COMPLETED', 'ABANDONED')
    AND (winner_id IS NULL OR status = 'COMPLETED')
    AND (status <> 'ABANDONED' OR cup_name IS NULL)
) NOT VALID;
