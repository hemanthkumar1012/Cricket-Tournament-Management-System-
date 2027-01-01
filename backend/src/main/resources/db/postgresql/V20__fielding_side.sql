ALTER TABLE ball_events ADD CONSTRAINT ck_bowler_not_batting
    CHECK (bowler_id NOT IN (striker_id, non_striker_id)) NOT VALID;
ALTER TABLE innings ADD CONSTRAINT ck_bowler_not_at_crease
    CHECK (current_bowler_id NOT IN (current_striker_id, current_non_striker_id)) NOT VALID;
